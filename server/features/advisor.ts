import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AccountIdentity } from '../auth/session.ts'
import { studentPublicId } from '../auth/accounts.ts'
import type { Prisma, PrismaClient } from '../generated/prisma/client.ts'
import { ProfileError } from '../profile/errors.ts'
import { validateProfilePatch } from '../profile/validation.ts'
import { planningData } from './planner.ts'
import { body, id, invalid, method, missing, role, send, text } from './http.ts'

const studentFields = {
  user_id: true,
  preferred_name: true,
  student_status: true,
  users: { select: { full_name: true, university_email: true, account_status: true } },
} satisfies Prisma.student_profilesSelect

export function activeAssignment(advisorId: bigint) {
  const now = new Date()
  return { advisor_user_id: advisorId, assigned_at: { lte: now },
    OR: [{ ended_at: null }, { ended_at: { gt: now } }] }
}

export async function advisorRoutes(
  db: PrismaClient, identity: AccountIdentity, url: URL, request: IncomingMessage, response: ServerResponse,
) {
  role(identity, 'advisor')
  if (url.pathname === '/api/advisor/profile') {
    method(request, response, 'GET', 'PATCH')
    const where = { id: identity.userId, role: 'advisor' as const, account_status: 'active' as const }
    const select = { id: true, full_name: true, university_email: true }
    const row = request.method === 'GET'
      ? await db.users.findUnique({ where, select })
      : await db.users.update({ where, select, data: {
        full_name: text((await body(request, 'fullName')).fullName, 'fullName', 2, 150),
      } })
    if (!row) missing('Advisor profile not found.')
    return send(response, { id: row.id.toString(), fullName: row.full_name, email: row.university_email, role: 'advisor' })
  }
  const base = '/api/advisor/students'
  if (url.pathname === base) {
    method(request, response, 'GET', 'POST')
    if (request.method === 'GET') {
      const q = text(url.searchParams.get('q') ?? '', 'q', 0, 120)
      const studentId = /^(student-)?[1-9][0-9]{0,17}$/.test(q) ? BigInt(q.replace('student-', '')) : undefined
      const rows = await db.student_profiles.findMany({
        where: {
          advisor_assignments: { some: activeAssignment(identity.userId) }, users: { role: 'student' },
          ...(q && { OR: [
            { preferred_name: { contains: q, mode: 'insensitive' } },
            { users: { full_name: { contains: q, mode: 'insensitive' } } },
            { users: { university_email: { contains: q, mode: 'insensitive' } } },
            ...(studentId === undefined ? [] : [{ user_id: studentId }]),
          ] }),
        },
        select: studentFields, orderBy: { user_id: 'asc' }, take: 50,
      })
      return send(response, { students: rows.map(studentSummary) })
    }
    const input = await body(request, 'fullName', 'email', 'studentStatus')
    return send(response, await createAssignedStudent(db, identity.userId, input), 201)
  }

  const match = /^\/api\/advisor\/students\/([^/]+)$/.exec(url.pathname)
  if (!match) missing()
  method(request, response, 'GET', 'PATCH')
  const target = id(match[1])
  const where = { user_id: target, users: { role: 'student' as const }, advisor_assignments: { some: activeAssignment(identity.userId) } }
  if (request.method === 'GET') {
    const profile = await db.student_profiles.findFirst({
      where, select: {
        ...studentFields, career_goal: true, gpa: true, expected_graduation: true,
        recorded_completed_credits: true, recorded_required_credits: true,
        programs: { select: { program_name: true, required_credits: true } },
        concentrations: { select: { concentration_name: true } },
        profile_interests: { select: { interest_name: true }, orderBy: { display_order: 'asc' } },
        course_history: { select: { course_code_snapshot: true, course_title_snapshot: true,
          completion_status: true, earned_credits: true, courses: { select: { course_code: true, title: true } },
          terms: { select: { term_name: true } } } },
        profile_change_events: { orderBy: { id: 'desc' }, take: 100,
          select: { id: true, actor_user_id: true, changed_at: true, changed_fields: true, actor: { select: { role: true } } } },
      },
    })
    if (!profile) missing('Assigned student not found.')
    return send(response, {
      ...studentSummary(profile),
      careerGoal: profile.career_goal,
      gpa: profile.gpa?.toString() ?? null,
      expectedGraduation: profile.expected_graduation?.toISOString().slice(0, 10) ?? null,
      program: profile.programs?.program_name ?? null,
      concentration: profile.concentrations?.concentration_name ?? null,
      academicInterests: profile.profile_interests.map((entry) => entry.interest_name),
      progress: {
        completedCredits: profile.recorded_completed_credits?.toNumber() ?? profile.course_history
          .filter((row) => ['completed', 'transferred'].includes(row.completion_status))
          .reduce((total, row) => total + row.earned_credits.toNumber(), 0),
        requiredCredits: (profile.recorded_required_credits ?? profile.programs?.required_credits)?.toNumber() ?? null,
      },
      courseHistory: profile.course_history.map((row) => ({
        code: row.course_code_snapshot ?? row.courses?.course_code ?? null,
        title: row.course_title_snapshot ?? row.courses?.title ?? null,
        status: row.completion_status, credits: row.earned_credits.toNumber(), term: row.terms?.term_name ?? null,
      })),
      planning: await planningData(db, target),
      history: profile.profile_change_events.map((event) => ({
        id: event.id.toString(), actorId: event.actor_user_id.toString(), actorRole: event.actor.role,
        changedAt: event.changed_at, changedFields: event.changed_fields,
      })),
    })
  }

  const input = await body(request, 'preferredName', 'careerGoal', 'academicInterests', 'studentStatus')
  return send(response, await updateAssignedStudent(db, identity.userId, target, input))
}

export async function createAssignedStudent(db: PrismaClient, advisorId: bigint, input: Record<string, unknown>) {
  const fullName = text(input.fullName, 'fullName', 2, 100)
  const email = text(input.email, 'email', 3, 255).toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid('email', 'Enter a valid email address.')
  const status = input.studentStatus === undefined ? 'Prospective student' : studentStatus(input.studentStatus)
  const student = await db.$transaction(async (tx) => {
    const [user] = await tx.$queryRaw<{ id: bigint }[]>`
      INSERT INTO users (full_name, university_email, role, account_status, updated_at)
      VALUES (${fullName}, ${email}, 'student', 'pending', CURRENT_TIMESTAMP)
      ON CONFLICT (university_email) DO NOTHING
      RETURNING id
    `
    if (!user) throw new ProfileError(409, 'CONFLICT', 'A student record already uses this email.')
    const profile = await tx.student_profiles.create({
      data: { user_id: user.id, preferred_name: fullName, student_status: status }, select: studentFields,
    })
    await tx.advisor_assignments.create({ data: {
      advisor_user_id: advisorId, student_user_id: user.id,
      assigned_at: new Date(Math.floor(Date.now() / 1000) * 1000),
    } })
    await recordChange(tx, user.id, advisorId, ['studentRecordCreated'])
    return profile
  })
  return studentSummary(student)
}

export async function updateAssignedStudent(
  db: PrismaClient, advisorId: bigint, target: bigint, input: Record<string, unknown>,
) {
  const where = { user_id: target, users: { role: 'student' as const },
    advisor_assignments: { some: activeAssignment(advisorId) } }
  const { studentStatus: status, ...editable } = input
  if (!Object.keys(input).length) invalid('profile', 'Send at least one editable field.')
  const patch = Object.keys(editable).length ? validateProfilePatch(editable) : {}
  const nextStatus = status === undefined ? undefined : studentStatus(status)
  return db.$transaction(async (tx) => {
    // Serialize advisor edits with student self-service updates.
    const locked = await tx.$queryRaw<{ user_id: bigint }[]>`
      SELECT p.user_id FROM student_profiles p JOIN advisor_assignments a
        ON a.student_user_id = p.user_id
      WHERE p.user_id = ${target} AND a.advisor_user_id = ${advisorId}
        AND a.assigned_at <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
        AND (a.ended_at IS NULL OR a.ended_at > (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'))
      FOR UPDATE OF p
    `
    if (!locked.length) missing('Assigned student not found.')
    const prior = await tx.student_profiles.findFirst({
      where, select: { preferred_name: true, career_goal: true, student_status: true,
        profile_interests: { select: { interest_name: true }, orderBy: { display_order: 'asc' } } },
    })
    if (!prior) missing('Assigned student not found.')
    const fields: string[] = []
    if (patch.preferredName !== undefined && prior.preferred_name !== patch.preferredName) fields.push('preferredName')
    if (patch.careerGoal !== undefined && prior.career_goal !== patch.careerGoal) fields.push('careerGoal')
    if (nextStatus !== undefined && prior.student_status !== nextStatus) fields.push('studentStatus')
    if (patch.academicInterests && JSON.stringify(patch.academicInterests) !==
        JSON.stringify(prior.profile_interests.map((row) => row.interest_name))) fields.push('academicInterests')
    if (fields.length) {
      await tx.student_profiles.update({
        where,
        data: {
          preferred_name: patch.preferredName, career_goal: patch.careerGoal, student_status: nextStatus,
          ...(fields.includes('academicInterests') && { profile_interests: { deleteMany: {},
            create: patch.academicInterests?.map((interest_name, display_order) => ({ interest_name, display_order })) } }),
        }, select: { user_id: true },
      })
      await recordChange(tx, target, advisorId, fields)
    }
    return { id: target.toString(), changedFields: fields }
  })
}

function studentSummary(row: Prisma.student_profilesGetPayload<{ select: typeof studentFields }>) {
  return {
    id: row.user_id.toString(), profileId: studentPublicId(row.user_id), preferredName: row.preferred_name,
    fullName: row.users.full_name, email: row.users.university_email, studentStatus: row.student_status,
    accountStatus: row.users.account_status,
  }
}

function studentStatus(value: unknown) {
  const allowed = ['Prospective student', 'Current graduate student', 'Returning graduate student', 'Alumni']
  if (typeof value !== 'string' || !allowed.includes(value)) invalid('studentStatus', 'Choose a supported student status.')
  return value
}

async function recordChange(tx: Prisma.TransactionClient, studentId: bigint, advisorId: bigint, fields: string[]) {
  await tx.profile_change_events.create({ data: {
    profile_user_id: studentId, actor_user_id: advisorId, changed_fields: fields,
  }, select: { id: true } })
}

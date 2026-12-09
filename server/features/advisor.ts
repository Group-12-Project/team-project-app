import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AccountIdentity } from '../auth/session.ts'
import { studentPublicId } from '../auth/accounts.ts'
import { Prisma, type PrismaClient } from '../generated/prisma/client.ts'
import { ProfileError } from '../profile/errors.ts'
import { validateProfilePatch } from '../profile/validation.ts'
import { body, id, invalid, method, missing, role, send, text } from './http.ts'

const studentFields = {
  user_id: true,
  preferred_name: true,
  student_status: true,
  users: { select: { full_name: true, university_email: true, account_status: true } },
} satisfies Prisma.student_profilesSelect

function active(advisorId: bigint) {
  return { advisor_user_id: advisorId, ended_at: null, assigned_at: { lte: new Date() } }
}

export async function advisorRoutes(
  db: PrismaClient, identity: AccountIdentity, url: URL, request: IncomingMessage, response: ServerResponse,
) {
  role(identity, 'advisor')
  const base = '/api/advisor/students'
  if (url.pathname === base) {
    method(request, response, 'GET', 'POST')
    if (request.method === 'GET') {
      const q = text(url.searchParams.get('q') ?? '', 'q', 0, 120)
      const studentId = /^(student-)?[1-9][0-9]{0,17}$/.test(q) ? BigInt(q.replace('student-', '')) : undefined
      const rows = await db.student_profiles.findMany({
        where: {
          advisor_assignments: { some: active(identity.userId) },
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
    const fullName = text(input.fullName, 'fullName', 2, 100)
    const email = text(input.email, 'email', 3, 255).toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid('email', 'Enter a valid email address.')
    const status = input.studentStatus === undefined ? 'Prospective student' : studentStatus(input.studentStatus)
    try {
      const student = await db.$transaction(async (tx) => {
        const user = await tx.users.create({
          data: { full_name: fullName, university_email: email, role: 'student', account_status: 'pending' },
          select: { id: true },
        })
        const profile = await tx.student_profiles.create({
          data: { user_id: user.id, preferred_name: fullName, student_status: status }, select: studentFields,
        })
        await tx.advisor_assignments.create({ data: { advisor_user_id: identity.userId, student_user_id: user.id } })
        await recordChange(tx, user.id, identity.userId, ['studentRecordCreated'])
        return profile
      })
      return send(response, studentSummary(student), 201)
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ProfileError(409, 'CONFLICT', 'A student record already uses this email.')
      }
      throw error
    }
  }

  const match = /^\/api\/advisor\/students\/([^/]+)$/.exec(url.pathname)
  if (!match) missing()
  method(request, response, 'GET', 'PATCH')
  const target = id(match[1])
  const where = { user_id: target, advisor_assignments: { some: active(identity.userId) } }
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
        semester_plans: { select: { plan_id: true, plan_name: true, terms: { select: { term_name: true } },
          planned_courses: { select: { course_offerings: { select: { section: true,
            courses: { select: { course_code: true, title: true, credits: true } } } } } } } },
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
      plans: profile.semester_plans.map((plan) => ({
        id: plan.plan_id.toString(), name: plan.plan_name, term: plan.terms.term_name,
        courses: plan.planned_courses.map(({ course_offerings: item }) => ({
          code: item.courses.course_code, title: item.courses.title, section: item.section, credits: item.courses.credits.toNumber(),
        })),
      })),
      history: profile.profile_change_events.map((event) => ({
        id: event.id.toString(), actorId: event.actor_user_id.toString(), actorRole: event.actor.role,
        changedAt: event.changed_at, changedFields: event.changed_fields,
      })),
    })
  }

  const input = await body(request, 'preferredName', 'careerGoal', 'academicInterests', 'studentStatus')
  const { studentStatus: status, ...editable } = input
  if (!Object.keys(input).length) invalid('profile', 'Send at least one editable field.')
  const patch = Object.keys(editable).length ? validateProfilePatch(editable) : {}
  const nextStatus = status === undefined ? undefined : studentStatus(status)
  const result = await db.$transaction(async (tx) => {
    // Serialize advisor edits with student self-service updates.
    const locked = await tx.$queryRaw<{ user_id: bigint }[]>`
      SELECT p.user_id FROM student_profiles p JOIN advisor_assignments a
        ON a.student_user_id = p.user_id
      WHERE p.user_id = ${target} AND a.advisor_user_id = ${identity.userId}
        AND a.ended_at IS NULL AND a.assigned_at <= CURRENT_TIMESTAMP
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
        where: { user_id: target, advisor_assignments: { some: active(identity.userId) } },
        data: {
          preferred_name: patch.preferredName, career_goal: patch.careerGoal, student_status: nextStatus,
          ...(fields.includes('academicInterests') && { profile_interests: { deleteMany: {},
            create: patch.academicInterests?.map((interest_name, display_order) => ({ interest_name, display_order })) } }),
        }, select: { user_id: true },
      })
      await recordChange(tx, target, identity.userId, fields)
    }
    return { id: target.toString(), changedFields: fields }
  })
  return send(response, result)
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

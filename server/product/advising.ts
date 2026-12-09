import { Prisma, type PrismaClient } from '../generated/prisma/client.ts'
import { validateProfilePatch } from '../profile/validation.ts'
import { planningData } from './planning.ts'
import { fields, identifier, inputText, invalid, missing } from './validation.ts'

const recordFields = {
  user_id: true, preferred_name: true, student_status: true, career_goal: true,
  users: { select: { full_name: true, university_email: true, account_status: true } },
  profile_interests: { select: { interest_name: true }, orderBy: { display_order: 'asc' } },
} satisfies Prisma.student_profilesSelect

const activeAssignment = (advisor: bigint) => {
  const now = new Date()
  return { advisor_user_id: advisor, assigned_at: { lte: now },
    OR: [{ ended_at: null }, { ended_at: { gt: now } }] }
}

function recordSummary(row: Prisma.student_profilesGetPayload<{ select: typeof recordFields }>) {
  return {
    id: String(row.user_id), fullName: row.users.full_name, preferredName: row.preferred_name ?? '',
    status: row.student_status, accountStatus: row.users.account_status, email: row.users.university_email,
    careerGoal: row.career_goal ?? '', interests: row.profile_interests.map(({ interest_name }) => interest_name),
  }
}

export async function advisorSearch(db: PrismaClient, advisor: bigint, query: string) {
  const contains = query.trim().slice(0, 100)
  const profiles = await db.student_profiles.findMany({
    where: { advisor_assignments: { some: activeAssignment(advisor) }, users: { role: 'student' },
      ...(contains && { OR: [
        { preferred_name: { contains, mode: 'insensitive' } },
        { users: { full_name: { contains, mode: 'insensitive' } } },
        { users: { university_email: { contains, mode: 'insensitive' } } },
        ...(/^[1-9]\d{0,17}$/.test(contains) ? [{ user_id: BigInt(contains) }] : []),
      ] }),
    },
    select: recordFields, orderBy: [{ preferred_name: 'asc' }, { user_id: 'asc' }], take: 75,
  })
  return profiles.map(recordSummary)
}

async function assigned(db: PrismaClient | Prisma.TransactionClient, advisor: bigint, owner: bigint) {
  const row = await db.student_profiles.findFirst({
    where: { user_id: owner, advisor_assignments: { some: activeAssignment(advisor) }, users: { role: 'student' } },
    select: recordFields,
  })
  if (!row) throw missing('No active assignment was found for this student.')
  return row
}

export async function advisorDetail(db: PrismaClient, advisor: bigint, value: string) {
  const owner = identifier(value, 'student')
  return db.$transaction(async (tx) => {
    const row = await assigned(tx, advisor, owner)
    const plan = await planningData(tx, owner)
    const events = await tx.profile_change_events.findMany({
      where: { profile_user_id: owner, actor: { role: 'advisor' } },
      select: { id: true, changed_at: true, changed_fields: true, actor: { select: { full_name: true } } },
      orderBy: { id: 'desc' }, take: 25,
    })
    return { ...recordSummary(row), plan, events: events.map((event) => ({
      id: String(event.id), date: event.changed_at.toISOString(), fields: event.changed_fields, advisor: event.actor.full_name,
    })) }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
}

export async function advisorCreate(db: PrismaClient, advisor: bigint, body: unknown) {
  const data = fields(body, ['fullName', 'email'])
  const fullName = inputText(data.fullName, 'fullName', 150, 2)
  const email = inputText(data.email, 'email', 255).toLowerCase()
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw invalid('email', 'Enter a complete email address.')
  try {
    return await db.$transaction(async (tx) => {
      const user = await tx.users.create({
        data: { full_name: fullName, university_email: email, role: 'student', account_status: 'pending' },
        select: { id: true },
      })
      await tx.student_profiles.create({
        data: { user_id: user.id, preferred_name: fullName.slice(0, 60), student_status: 'Current student' },
        select: { user_id: true },
      })
      // PostgreSQL rounds timestamp(0) to the nearest second. Truncate here so
      // the new assignment is active when the browser immediately opens it.
      const assignedAt = new Date(Math.floor(Date.now() / 1_000) * 1_000)
      await tx.advisor_assignments.create({
        data: { advisor_user_id: advisor, student_user_id: user.id, assigned_at: assignedAt },
        select: { student_user_id: true },
      })
      await tx.profile_change_events.create({
        data: { profile_user_id: user.id, actor_user_id: advisor, changed_fields: ['student record created'] },
        select: { id: true },
      })
      return { id: String(user.id) }
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw invalid('email', 'A record already uses this email address.')
    }
    throw error
  }
}

export async function advisorUpdate(db: PrismaClient, advisor: bigint, value: string, body: unknown) {
  const owner = identifier(value, 'student')
  const patch = validateProfilePatch(fields(body, ['preferredName', 'careerGoal']))
  await db.$transaction(async (tx) => {
    const current = await assigned(tx, advisor, owner)
    const updates = {
      ...(patch.preferredName !== undefined && patch.preferredName !== current.preferred_name && { preferred_name: patch.preferredName }),
      ...(patch.careerGoal !== undefined && patch.careerGoal !== current.career_goal && { career_goal: patch.careerGoal }),
    }
    if (!Object.keys(updates).length) return
    await tx.student_profiles.update({ where: { user_id: owner }, data: updates, select: { user_id: true } })
    await tx.profile_change_events.create({
      data: { profile_user_id: owner, actor_user_id: advisor, changed_fields: Object.keys(updates).map(
        (key) => key === 'preferred_name' ? 'preferredName' : 'careerGoal',
      ) },
      select: { id: true },
    })
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
}

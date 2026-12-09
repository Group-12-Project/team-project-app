import { Prisma, type PrismaClient } from '../generated/prisma/client.ts'
import { activeAssignment, createAssignedStudent, updateAssignedStudent } from '../features/advisor.ts'
import { planningData } from './planning.ts'
import { fields, identifier, missing } from './validation.ts'

const recordFields = {
  user_id: true, preferred_name: true, student_status: true, career_goal: true,
  users: { select: { full_name: true, university_email: true, account_status: true } },
  profile_interests: { select: { interest_name: true }, orderBy: { display_order: 'asc' } },
} satisfies Prisma.student_profilesSelect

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
  const result = await createAssignedStudent(db, advisor, { ...data, studentStatus: 'Current graduate student' })
  return { id: result.id }
}

export async function advisorUpdate(db: PrismaClient, advisor: bigint, value: string, body: unknown) {
  await updateAssignedStudent(db, advisor, identifier(value, 'student'), fields(body, ['preferredName', 'careerGoal']))
}

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { PrismaClient } from '../generated/prisma/client.ts'
import { readJson } from '../json.ts'
import { advisorCreate, advisorDetail, advisorSearch, advisorUpdate } from './advising.ts'
import { courseDetail, findCourses, moderate, ownReview, pendingReviews, saveReview } from './courses.ts'
import { lockProfile } from '../features/planner.ts'
import { changePlan, planningData } from './planning.ts'
import { fields, identifier, inputChoice, inputText, inputTime, invalid, missing, requireRole, type ProductAccount } from './validation.ts'

async function accountDetails(db: PrismaClient, account: ProductAccount) {
  const user = await db.users.findUnique({
    where: { id: account.userId },
    select: { full_name: true, university_email: true, role: true },
  })
  if (!user) throw missing('This account is unavailable.')
  return { name: user.full_name, email: user.university_email, role: user.role }
}

async function savePreferences(db: PrismaClient, owner: bigint, body: unknown) {
  const input = fields(body, ['start', 'end'])
  const clear = input.start === '' && input.end === ''
  const start = clear ? null : inputTime(input.start, 'start')
  const end = clear ? null : inputTime(input.end, 'end')
  if (start && end && end <= start) throw invalid('end', 'End time must be later than the start time.')
  const data = { preferred_start_time: start, preferred_end_time: end }
  await db.profile_preferences.upsert({
    where: { user_id: owner }, create: { user_id: owner, ...data }, update: data, select: { user_id: true },
  })
}

async function changeGoal(db: PrismaClient, owner: bigint, method: string, id: string | undefined, input: unknown) {
  const where = id ? { goal_id: identifier(id, 'goal'), student_user_id: owner } : null
  const body = method === 'DELETE' ? null : fields(input, ['kind', 'description'])
  const values = body && {
    kind: inputChoice(body.kind, 'kind', ['academic', 'specialization', 'career'] as const),
    description: inputText(body.description, 'description', 300, 3),
  }
  return db.$transaction(async (tx) => {
    await lockProfile(tx, owner)
    if (method === 'DELETE' && where) {
      if (!(await tx.profile_goals.deleteMany({ where })).count) throw missing('This goal is unavailable.')
    } else if (method === 'POST' && values) {
      if (await tx.profile_goals.count({ where: { student_user_id: owner } }) >= 20) {
        throw invalid('description', 'Remove a goal before adding another. You can save up to 20 goals.')
      }
      await tx.profile_goals.create({ data: { student_user_id: owner, ...values }, select: { goal_id: true } })
    } else if (where && values) {
      const previous = await tx.profile_goals.findFirst({ where, select: { kind: true } })
      if (!previous) throw missing('This goal is unavailable.')
      await tx.profile_goals.updateMany({ where, data: {
        ...values, ...(previous.kind !== values.kind && { is_primary: false }),
      } })
    } else {
      throw missing('This goal is unavailable.')
    }
  })
}

async function skills(db: PrismaClient, url: URL) {
  const query = (url.searchParams.get('q') ?? '').trim().slice(0, 100)
  const category = (url.searchParams.get('category') ?? '').trim().slice(0, 80)
  const [categories, rows] = await Promise.all([
    db.skills.findMany({ select: { category: true }, where: { category: { not: null } }, distinct: ['category'], orderBy: { category: 'asc' } }),
    db.skills.findMany({ where: {
      ...(category && { category }),
      ...(query && { OR: [
        { skill_name: { contains: query, mode: 'insensitive' } },
        { description: { contains: query, mode: 'insensitive' } },
      ] }),
    }, orderBy: { skill_name: 'asc' }, take: 100, include: { career_opportunities: {
      where: { publication_status: 'published' }, orderBy: { opportunity_id: 'asc' }, take: 1,
      select: { next_action: true, resource_url: true },
    } } }),
  ])
  return {
    categories: categories.map((row) => row.category),
    skills: rows.map((row) => {
      const resource = row.resource_url ?? row.career_opportunities[0]?.resource_url
      return {
        id: String(row.skill_id), name: row.skill_name, category: row.category, description: row.description,
        nextStep: row.next_step ?? row.career_opportunities[0]?.next_action ?? null,
        resource: resource && /^https:\/\//i.test(resource) ? resource : null,
      }
    }),
  }
}

export async function handleProduct(
  db: PrismaClient, account: ProductAccount, url: URL, request: IncomingMessage, response: ServerResponse,
) {
  const [resource, id, extra] = url.pathname.slice('/api/product/'.length).split('/')
  if (extra !== undefined || id === '') throw missing('This page is unavailable.')
  const method = request.method
  const query = url.searchParams.get('q') ?? ''
  const json = (value: unknown) => response.writeHead(200).end(JSON.stringify(value))
  const done = () => response.writeHead(204).end()
  switch (resource) {
    case 'account':
      if (!id && method === 'GET') return json(await accountDetails(db, account))
      break
    case 'courses':
      if (method === 'GET') return json(id ? await courseDetail(db, id) : await findCourses(db, query))
      break
    case 'skills':
      if (!id && method === 'GET') return json(await skills(db, url))
      break
    case 'reviews':
      if (id && method === 'GET') return json(await ownReview(db, account, id))
      if (id && method === 'PUT') return json(await saveReview(db, account, id, await readJson(request)))
      break
    case 'moderation':
      requireRole(account, 'admin')
      if (!id && method === 'GET') return json(await pendingReviews(db))
      if (id && method === 'PATCH') {
        await moderate(db, id, await readJson(request))
        return done()
      }
      break
    case 'planning':
      requireRole(account, 'student')
      if (!id && method === 'GET') return json(await planningData(db, account.userId))
      if (id && (method === 'PUT' || method === 'DELETE')) {
        await changePlan(db, account.userId, id, method === 'PUT')
        return json(await planningData(db, account.userId))
      }
      break
    case 'preferences':
      requireRole(account, 'student')
      if (!id && method === 'PUT') {
        await savePreferences(db, account.userId, await readJson(request))
        return done()
      }
      break
    case 'goals':
      requireRole(account, 'student')
      if ((!id && method === 'POST') || (id && (method === 'PATCH' || method === 'DELETE'))) {
        await changeGoal(db, account.userId, method, id, method === 'DELETE' ? undefined : await readJson(request))
        return done()
      }
      break
    case 'advising':
      requireRole(account, 'advisor')
      if (method === 'GET') return json(id ? await advisorDetail(db, account.userId, id) : await advisorSearch(db, account.userId, query))
      if (!id && method === 'POST') return json(await advisorCreate(db, account.userId, await readJson(request)))
      if (id && method === 'PATCH') {
        await advisorUpdate(db, account.userId, id, await readJson(request))
        return done()
      }
      break
  }
  throw missing('This page or action is unavailable.')
}

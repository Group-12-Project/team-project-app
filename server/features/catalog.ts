import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AccountIdentity } from '../auth/session.ts'
import type { Prisma, PrismaClient } from '../generated/prisma/client.ts'
import { ProfileError } from '../profile/errors.ts'
import { body, id, invalid, method, missing, role, send, text } from './http.ts'

const dimensions = {
  workload: 'workload_rating', difficulty: 'difficulty_rating', reading: 'reading_rating',
  testing: 'testing_rating', groupWork: 'group_work_rating',
} as const
const average = { rating: true, workload_rating: true, difficulty_rating: true,
  reading_rating: true, testing_rating: true, group_work_rating: true } as const
const selection = {
  course_id: true, course_code: true, title: true, credits: true, description: true, learning_outcomes: true,
  course_prerequisites_course_prerequisites_course_idTocourses: {
    where: { courses_course_prerequisites_prerequisite_course_idTocourses: { publication_status: 'published' } },
    select: { courses_course_prerequisites_prerequisite_course_idTocourses: { select: { course_id: true, course_code: true, title: true } } },
  },
} satisfies Prisma.coursesSelect
const reviewSelect = {
  review_id: true, review_text: true, created_at: true, updated_at: true, moderation_status: true,
  ...average,
  student_profiles: { select: { student_status: true } },
} satisfies Prisma.course_reviewsSelect

function review(row: Prisma.course_reviewsGetPayload<{ select: typeof reviewSelect }>) {
  return {
    id: row.review_id.toString(), text: row.review_text, rating: row.rating, status: row.moderation_status,
    ratings: Object.fromEntries(Object.entries(dimensions).map(([key, column]) => [key, row[column]])),
    alumni: /\balumn(?:i|us|a|ae)\b/i.test(row.student_profiles.student_status ?? ''),
    updatedAt: row.updated_at,
  }
}

function score(value: unknown, field: string) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 5) {
    invalid(field, 'Use an integer from 1 to 5.')
  }
  return value
}

async function courseRows(db: PrismaClient, where: Prisma.coursesWhereInput, limit: number) {
  return db.$transaction(async (tx) => {
    const courses = await tx.courses.findMany({
      where: { publication_status: 'published', ...where }, orderBy: [{ course_code: 'asc' }, { course_id: 'asc' }],
      take: limit, select: selection,
    })
    const reviews = await tx.course_reviews.groupBy({
      by: ['course_id'], where: { course_id: { in: courses.map(({ course_id }) => course_id) }, moderation_status: 'approved' },
      _avg: average, _count: { _all: true, ...average },
    })
    const stats = new Map(reviews.map((row) => [row.course_id, row]))
    return courses.map((row) => {
      const aggregate = stats.get(row.course_id)
      return {
        id: row.course_id.toString(),
        official: { code: row.course_code, title: row.title, credits: row.credits.toNumber(),
          description: row.description, learningOutcomes: row.learning_outcomes,
          prerequisites: row.course_prerequisites_course_prerequisites_course_idTocourses.map((item) => {
            const prerequisite = item.courses_course_prerequisites_prerequisite_course_idTocourses
            return { id: prerequisite.course_id.toString(), code: prerequisite.course_code, title: prerequisite.title }
          }) },
        community: {
          scale: { min: 1, max: 5 }, count: aggregate?._count._all ?? 0, average: aggregate?._avg.rating ?? null,
          ratings: Object.fromEntries(Object.entries(dimensions).map(([key, column]) =>
            [key, { average: aggregate?._avg[column] ?? null, count: aggregate?._count[column] ?? 0 }])),
        },
      }
    })
  }, { isolationLevel: 'RepeatableRead' })
}

export async function catalogRoutes(
  db: PrismaClient, identity: AccountIdentity, url: URL, request: IncomingMessage, response: ServerResponse,
) {
  if (url.pathname === '/api/courses') {
    method(request, response, 'GET')
    const q = text(url.searchParams.get('q') ?? '', 'q', 0, 120)
    return send(response, { courses: await courseRows(db, q ? { OR: [
      { course_code: { contains: q, mode: 'insensitive' } }, { title: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } }, { learning_outcomes: { contains: q, mode: 'insensitive' } },
    ] } : {}, 50) })
  }
  if (url.pathname === '/api/courses/compare') {
    method(request, response, 'GET')
    const ids = (url.searchParams.get('ids') ?? '').split(',').map(id)
    if (ids.length < 2 || ids.length > 5 || new Set(ids).size !== ids.length) invalid('ids', 'Select two to five distinct courses.')
    const courses = await courseRows(db, { course_id: { in: ids } }, 5)
    if (courses.length !== ids.length) missing('A selected course is unavailable.')
    return send(response, { courses: ids.map((courseId) => courses.find((row) => row.id === courseId.toString())) })
  }
  const match = /^\/api\/courses\/([^/]+)(?:\/(reviews|my-review))?$/.exec(url.pathname)
  if (!match) missing()
  const courseId = id(match[1])
  if (!match[2]) {
    method(request, response, 'GET')
    const [course] = await courseRows(db, { course_id: courseId }, 1)
    if (!course) missing('Course not found.')
    return send(response, course)
  }
  const course = await db.courses.findFirst({ where: { course_id: courseId, publication_status: 'published' }, select: { course_id: true, course_code: true } })
  if (!course) missing('Course not found.')
  if (match[2] === 'reviews') {
    method(request, response, 'GET')
    const rows = await db.course_reviews.findMany({
      where: { course_id: courseId, moderation_status: 'approved' }, orderBy: { review_id: 'desc' }, take: 50, select: reviewSelect,
    })
    return send(response, { reviews: rows.map(review) })
  }
  role(identity, 'student')
  method(request, response, 'GET', 'PUT')
  const lookup = { course_id: courseId, student_user_id: identity.userId }
  if (request.method === 'GET') {
    const row = await db.course_reviews.findFirst({ where: lookup, orderBy: { review_id: 'desc' }, select: reviewSelect })
    return send(response, { review: row ? review(row) : null })
  }
  const input = await body(request, 'rating', 'text', 'workload', 'difficulty', 'reading', 'testing', 'groupWork', 'publish')
  if (input.publish !== undefined && typeof input.publish !== 'boolean') invalid('publish', 'Use true or false.')
  const data = {
    rating: score(input.rating, 'rating'), review_text: text(input.text, 'text', 10, 2000),
    workload_rating: score(input.workload, 'workload'), difficulty_rating: score(input.difficulty, 'difficulty'),
    reading_rating: score(input.reading, 'reading'), testing_rating: score(input.testing, 'testing'),
    group_work_rating: score(input.groupWork, 'groupWork'),
  }
  const result = await db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ user_id: bigint }[]>`SELECT user_id FROM student_profiles WHERE user_id = ${identity.userId} FOR UPDATE`
    const eligible = locked.length && await tx.course_history.findFirst({
      where: { student_user_id: identity.userId, completion_status: 'completed', OR: [
        { course_id: courseId }, ...(course.course_code ? [{ course_id: null, course_code_snapshot: { equals: course.course_code, mode: 'insensitive' as const } }] : []),
      ] }, select: { history_id: true },
    })
    if (!eligible) throw new ProfileError(403, 'FORBIDDEN', 'A completed course is required to review it.')
    const previous = await tx.course_reviews.findFirst({ where: lookup, orderBy: { review_id: 'desc' }, select: reviewSelect })
    if (previous?.moderation_status === 'rejected') {
      throw new ProfileError(403, 'FORBIDDEN', 'A rejected review requires moderator review.')
    }
    const moderation_status = input.publish === true ? 'approved' : 'pending'
    return previous
      ? tx.course_reviews.update({ where: { review_id: previous.review_id, student_user_id: identity.userId }, data: { ...data, moderation_status }, select: reviewSelect })
      : tx.course_reviews.create({ data: { ...data, ...lookup, moderation_status }, select: reviewSelect })
  })
  return send(response, { review: review(result) })
}

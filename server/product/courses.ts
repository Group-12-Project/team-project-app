import { Prisma, type PrismaClient } from '../generated/prisma/client.ts'
import { fields, forbid, identifier, inputChoice, inputText, invalid, missing, type ProductAccount } from './validation.ts'

const dimensions = [
  { key: 'workload', label: 'Workload' },
  { key: 'difficulty', label: 'Technical difficulty' },
  { key: 'reading', label: 'Reading' },
  { key: 'testing', label: 'Testing' },
  { key: 'group_work', label: 'Group work' },
] as const

export const reviewDimensions = {
  workload: 'workload_rating', difficulty: 'difficulty_rating', reading: 'reading_rating',
  testing: 'testing_rating', group_work: 'group_work_rating',
} as const
const averages = { rating: true, workload_rating: true, difficulty_rating: true, reading_rating: true,
  testing_rating: true, group_work_rating: true } as const
function publicAverages(rows: Record<keyof typeof averages, number | null>) {
  return { rating: rows.rating, ...Object.fromEntries(Object.entries(reviewDimensions).map(([key, column]) => [key, rows[column]])) }
}
const published = { moderation_status: 'approved' } as const
const courseFields = { course_id: true, course_code: true, title: true, credits: true, description: true } as const
const reviewFields = { review_id: true, review_text: true, ...averages, moderation_status: true } as const

function reviewSummary(review: Prisma.course_reviewsGetPayload<{ select: typeof reviewFields }>) {
  return {
    id: String(review.review_id), rating: review.rating, text: review.review_text,
    workload: review.workload_rating, difficulty: review.difficulty_rating, reading: review.reading_rating,
    testing: review.testing_rating, group_work: review.group_work_rating, status: review.moderation_status,
  }
}

export async function findCourses(db: PrismaClient, query: string) {
  const contains = query.trim().slice(0, 100)
  const rows = await db.courses.findMany({
    where: {
      publication_status: 'published',
      ...(contains && { OR: [
        { course_code: { contains, mode: 'insensitive' } },
        { title: { contains, mode: 'insensitive' } },
        { description: { contains, mode: 'insensitive' } },
        { course_skills: { some: { skills: { skill_name: { contains, mode: 'insensitive' } } } } },
      ] }),
    },
    select: courseFields, orderBy: [{ course_code: 'asc' }, { course_id: 'asc' }], take: 100,
  })
  const summaries = rows.length ? await db.course_reviews.groupBy({
    by: ['course_id'], where: { ...published, course_id: { in: rows.map((row) => row.course_id) } },
    _avg: averages, _count: { _all: true },
  }) : []
  const byCourse = new Map(summaries.map((summary) => [summary.course_id, summary]))
  return { dimensions, courses: rows.map((row) => {
    const summary = byCourse.get(row.course_id)
    return {
      id: String(row.course_id), code: row.course_code, title: row.title,
      credits: Number(row.credits), description: row.description,
      averages: summary ? publicAverages(summary._avg) : null, reviewCount: summary?._count._all ?? 0,
    }
  }) }
}

export async function courseDetail(db: PrismaClient, value: string) {
  const id = identifier(value, 'course')
  const row = await db.courses.findFirst({
    where: { course_id: id, publication_status: 'published' },
    select: { ...courseFields, learning_outcomes: true,
      course_prerequisites_course_prerequisites_course_idTocourses: { select: {
        courses_course_prerequisites_prerequisite_course_idTocourses: { select: { course_code: true, title: true } },
      } },
    },
  })
  if (!row) throw missing('This course is unavailable.')
  const [reviews, summary] = await db.$transaction([
    db.course_reviews.findMany({
      where: { ...published, course_id: id },
      select: { ...reviewFields, student_profiles: { select: { student_status: true } } },
      orderBy: [{ updated_at: 'desc' }, { review_id: 'desc' }], take: 50,
    }),
    db.course_reviews.aggregate({ where: { ...published, course_id: id }, _avg: averages, _count: { _all: true } }),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
  return {
    id: String(id), title: row.title, code: row.course_code, credits: Number(row.credits),
    description: row.description, outcomes: row.learning_outcomes, dimensions,
    prerequisites: row.course_prerequisites_course_prerequisites_course_idTocourses.map(
      ({ courses_course_prerequisites_prerequisite_course_idTocourses: prerequisite }) =>
        prerequisite.course_code ?? prerequisite.title,
    ),
    reviews: reviews.map((review) => ({
      ...reviewSummary(review), contributor: /alumn/i.test(review.student_profiles.student_status ?? '') ? 'Alumni contributor' : 'Student contributor',
    })),
    averages: publicAverages(summary._avg), reviewCount: summary._count._all,
  }
}

export async function reviewEligibility(db: PrismaClient | Prisma.TransactionClient, account: ProductAccount, course: bigint) {
  if (account.role !== 'student') return false
  const publishedCourse = await db.courses.findFirst({
    where: { course_id: course, publication_status: 'published' }, select: { course_code: true },
  })
  if (!publishedCourse) return false
  const enrollment = await db.course_history.findFirst({
    where: { student_user_id: account.userId, completion_status: { in: ['completed', 'transferred'] },
      AND: [
        { OR: [{ course_id: course }, ...(publishedCourse.course_code ? [{
          course_id: null, course_code_snapshot: { equals: publishedCourse.course_code, mode: 'insensitive' as const },
        }] : [])] },
        { student_profiles: { OR: [{ student_status: null },
          { NOT: { student_status: { contains: 'prospective', mode: 'insensitive' } } }] } },
      ],
    }, select: { history_id: true },
  })
  return Boolean(enrollment)
}

export async function writeReview(
  db: PrismaClient, account: ProductAccount, course: bigint,
  changes: Pick<Prisma.course_reviewsUncheckedCreateInput, 'rating' | 'review_text' | (typeof reviewDimensions)[keyof typeof reviewDimensions]>,
  submitted: boolean,
) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT user_id FROM student_profiles WHERE user_id = ${account.userId} FOR UPDATE`
    if (!(await reviewEligibility(tx, account, course))) {
      throw forbid('You can review published courses you completed or transferred.')
    }
    const identity = { student_user_id: account.userId, course_id: course, product_slot: 1 }
    const data = { ...changes, submitted_for_review: submitted, moderation_status: 'pending' as const }
    return tx.course_reviews.upsert({
      where: { student_user_id_course_id_product_slot: identity },
      create: { ...identity, ...data }, update: { ...data, revision: { increment: 1 } },
      select: { ...reviewFields, created_at: true, updated_at: true, student_profiles: { select: { student_status: true } } },
    })
  })
}

export async function ownReview(db: PrismaClient, account: ProductAccount, value: string) {
  const course = identifier(value, 'course')
  const eligible = await reviewEligibility(db, account, course)
  const review = eligible ? await db.course_reviews.findUnique({
    where: { student_user_id_course_id_product_slot: { student_user_id: account.userId, course_id: course, product_slot: 1 } },
    select: reviewFields,
  }) : null
  return { eligible, dimensions, review: review ? reviewSummary(review) : null }
}

export async function saveReview(db: PrismaClient, account: ProductAccount, value: string, body: unknown) {
  const course = identifier(value, 'course')
  const data = fields(body, ['rating', 'text', ...dimensions.map(({ key }) => key)])
  const rating = (key: string) => {
    const v = data[key]
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > 5) throw invalid(key, 'Choose a rating from 1 to 5.')
    return v
  }
  return reviewSummary(await writeReview(db, account, course, {
    rating: rating('rating'), review_text: inputText(data.text, 'text', 2000, 5),
    workload_rating: rating('workload'), difficulty_rating: rating('difficulty'), reading_rating: rating('reading'),
    testing_rating: rating('testing'), group_work_rating: rating('group_work'),
  }, true))
}

export async function pendingReviews(db: PrismaClient) {
  const reviews = await db.course_reviews.findMany({
    where: { product_slot: 1, moderation_status: 'pending', submitted_for_review: true },
    select: { ...reviewFields, revision: true, courses: { select: { title: true, course_code: true } } },
    orderBy: [{ updated_at: 'asc' }, { review_id: 'asc' }], take: 100,
  })
  return { dimensions, reviews: reviews.map((review) => ({
    ...reviewSummary(review), courseTitle: review.courses.title, courseCode: review.courses.course_code,
    version: review.revision,
  })) }
}

export async function moderate(db: PrismaClient, value: string, body: unknown) {
  const id = identifier(value, 'review')
  const data = fields(body, ['status', 'version'])
  const status = inputChoice(data.status, 'status', ['approved', 'rejected'] as const)
  const version = data.version
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) {
    throw invalid('version', 'Reload the review before deciding.')
  }
  const result = await db.course_reviews.updateMany({
    where: { review_id: id, moderation_status: 'pending', product_slot: 1, submitted_for_review: true, revision: version },
    data: { moderation_status: status },
  })
  if (!result.count) throw missing('This review changed. Reload the queue to see its latest version.')
}

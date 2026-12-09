import { Prisma, type PrismaClient } from '../generated/prisma/client.ts'
import { dateLabel, identifier, invalid, missing, timeLabel } from './validation.ts'

const catalogSelect = {
  course_id: true, course_code: true, title: true, credits: true, description: true,
  course_prerequisites_course_prerequisites_course_idTocourses: {
    select: {
      courses_course_prerequisites_prerequisite_course_idTocourses: { select: { course_id: true, course_code: true } },
    },
  },
} satisfies Prisma.coursesSelect
type Course = Prisma.coursesGetPayload<{ select: typeof catalogSelect }>

export function courseSummary(row: Course) {
  return {
    id: String(row.course_id), code: row.course_code ?? `Course ${row.course_id}`,
    title: row.title, credits: Number(row.credits), description: row.description,
    prerequisites: row.course_prerequisites_course_prerequisites_course_idTocourses.map(
      ({ courses_course_prerequisites_prerequisite_course_idTocourses: course }) =>
        course.course_code ?? `Course ${course.course_id}`,
    ),
  }
}

const termSelect = { term_id: true, term_name: true, academic_year: true, start_date: true, end_date: true } as const

function termSummary(term: Prisma.termsGetPayload<{ select: typeof termSelect }>) {
  return {
    id: String(term.term_id), name: term.term_name, year: term.academic_year,
    start: dateLabel(term.start_date), end: dateLabel(term.end_date),
  }
}

const offeringInclude = {
  courses: { select: catalogSelect }, terms: { select: termSelect },
  meeting_times: { select: { weekday: true, start_time: true, end_time: true }, orderBy: { weekday: 'asc' } },
} satisfies Prisma.course_offeringsInclude

function offeringSummary(offering: Prisma.course_offeringsGetPayload<{ include: typeof offeringInclude }>) {
  return {
    id: String(offering.offering_id), termId: String(offering.term_id), section: offering.section,
    delivery: offering.delivery_mode, course: courseSummary(offering.courses),
    meetings: offering.meeting_times.map((meeting) => ({
      day: meeting.weekday, start: timeLabel(meeting.start_time), end: timeLabel(meeting.end_time),
    })),
  }
}

export async function planningData(db: PrismaClient | Prisma.TransactionClient, owner: bigint) {
  const today = new Date(new Date().toISOString().slice(0, 10))
  const profile = await db.student_profiles.findUnique({
    where: { user_id: owner },
    select: {
      programs: { select: {
        program_name: true, required_credits: true,
        program_courses: { where: { courses: { publication_status: 'published' } }, select: {
          requirement_type: true, courses: { select: catalogSelect },
        }, orderBy: { course_id: 'asc' } },
      } },
      concentrations: { select: { concentration_name: true } },
      recorded_completed_credits: true,
      career_goal: true,
      profile_interests: { select: { interest_name: true }, orderBy: { display_order: 'asc' } },
      profile_goals: { select: { goal_id: true, kind: true, description: true }, orderBy: { goal_id: 'asc' } },
      profile_preferences: { select: { preferred_start_time: true, preferred_end_time: true } },
      course_history: {
        select: { history_id: true, course_id: true, course_code_snapshot: true, course_title_snapshot: true,
          earned_credits: true, completion_status: true, courses: { select: { course_code: true, title: true } },
          terms: { select: termSelect } },
        orderBy: { history_id: 'asc' },
      },
      semester_plans: { select: { terms: { select: termSelect },
        planned_courses: { where: { course_offerings: { courses: { publication_status: 'published' } } },
          select: { course_offerings: { include: offeringInclude } }, orderBy: { offering_id: 'asc' } },
      }, orderBy: { plan_id: 'asc' } },
    },
  })
  if (!profile) throw missing('This student profile is unavailable.')
  const terms = await db.terms.findMany({
    where: { start_date: { gt: today } }, select: termSelect, orderBy: { start_date: 'asc' },
  })
  const offerings = await db.course_offerings.findMany({
    where: { term_id: { in: terms.map((term) => term.term_id) }, courses: { publication_status: 'published' } },
    include: offeringInclude, orderBy: [{ term_id: 'asc' }, { course_id: 'asc' }, { section: 'asc' }],
  })
  return {
    today: dateLabel(today), program: profile.programs?.program_name ?? null,
    specialization: profile.concentrations?.concentration_name ?? null,
    requiredCredits: profile.programs?.required_credits == null ? null : Number(profile.programs.required_credits),
    completedCredits: profile.recorded_completed_credits == null ? null : Number(profile.recorded_completed_credits),
    requirements: profile.programs?.program_courses.map((item) => ({
      ...courseSummary(item.courses), category: item.requirement_type,
    })) ?? [],
    history: profile.course_history.map((item) => ({
      id: String(item.history_id), courseId: item.course_id == null ? null : String(item.course_id),
      code: item.courses?.course_code ?? item.course_code_snapshot,
      title: item.courses?.title ?? item.course_title_snapshot ?? 'Course record',
      status: item.completion_status, credits: Number(item.earned_credits),
      term: item.terms ? termSummary(item.terms) : null,
    })),
    plans: profile.semester_plans.map((row) => ({
      term: termSummary(row.terms),
      offerings: row.planned_courses.map((item) => offeringSummary(item.course_offerings)),
    })),
    terms: terms.map(termSummary),
    offerings: offerings.map(offeringSummary),
    preferences: {
      start: timeLabel(profile.profile_preferences?.preferred_start_time ?? null),
      end: timeLabel(profile.profile_preferences?.preferred_end_time ?? null),
    },
    interests: profile.profile_interests.map(({ interest_name }) => interest_name),
    careerGoal: profile.career_goal,
    goals: profile.profile_goals.map((row) => ({ id: String(row.goal_id), kind: row.kind, description: row.description })),
  }
}

export async function changePlan(db: PrismaClient, owner: bigint, offeringValue: string, add: boolean) {
  const offeringId = identifier(offeringValue, 'offering')
  const today = new Date(new Date().toISOString().slice(0, 10))
  await db.$transaction(async (tx) => {
    const ownerRows = await tx.$queryRaw<unknown[]>`SELECT user_id FROM student_profiles WHERE user_id = ${owner} FOR UPDATE`
    if (!ownerRows.length) throw missing('This student profile is unavailable.')
    const offering = await tx.course_offerings.findUnique({
      where: { offering_id: offeringId }, select: {
        course_id: true, term_id: true, terms: { select: { start_date: true } },
        courses: { select: { publication_status: true } },
      },
    })
    if (!offering) throw missing('This offering is unavailable.')
    if (!offering.terms.start_date || offering.terms.start_date <= today) {
      throw invalid('offering', 'Choose an offering in an upcoming term.')
    }
    if (!add) {
      await tx.planned_courses.deleteMany({
        where: { offering_id: offeringId, semester_plans: { student_user_id: owner } },
      })
      return
    }
    if (offering.courses.publication_status !== 'published') throw missing('This offering is unavailable.')
    const duplicate = await tx.planned_courses.findFirst({
      where: { course_offerings: { course_id: offering.course_id, term_id: offering.term_id },
        semester_plans: { student_user_id: owner } },
      select: { offering_id: true },
    })
    if (duplicate) throw invalid('offering', 'This course is already in your plan for this term.')
    const plan = await tx.semester_plans.findFirst({
      where: { student_user_id: owner, term_id: offering.term_id }, orderBy: { plan_id: 'asc' },
      select: { plan_id: true },
    }) ?? await tx.semester_plans.create({
      data: { student_user_id: owner, term_id: offering.term_id }, select: { plan_id: true },
    })
    await tx.planned_courses.create({ data: { plan_id: plan.plan_id, offering_id: offeringId }, select: { plan_id: true } })
  })
}

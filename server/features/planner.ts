import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AccountIdentity } from '../auth/session.ts'
import type { Prisma, PrismaClient } from '../generated/prisma/client.ts'
import { calculateProgress, normalizeCourseCode } from '../../src/services/pathwayService.js'
import { ProfileError } from '../profile/errors.ts'
import { body, id, invalid, method, missing, role, send, text } from './http.ts'

export const offeringSelect = {
  offering_id: true, course_id: true, term_id: true, section: true, delivery_mode: true,
  courses: { select: { course_code: true, title: true, credits: true } },
  meeting_times: { select: { weekday: true, start_time: true, end_time: true }, orderBy: [{ weekday: 'asc' }, { start_time: 'asc' }] },
} satisfies Prisma.course_offeringsSelect

const termSelect = { term_id: true, term_name: true, start_date: true, end_date: true } as const
const planSelect = {
  plan_id: true, plan_name: true, terms: { select: termSelect },
  planned_courses: { select: { course_offerings: { select: offeringSelect } }, orderBy: { offering_id: 'asc' } },
} satisfies Prisma.semester_plansSelect

function timeString(value: Date | null) {
  return value?.toISOString().slice(11, 16) ?? null
}

function offering(row: Prisma.course_offeringsGetPayload<{ select: typeof offeringSelect }>) {
  return {
    id: row.offering_id.toString(), courseId: row.course_id.toString(), termId: row.term_id.toString(),
    code: row.courses.course_code, title: row.courses.title, credits: row.courses.credits.toNumber(),
    section: row.section, deliveryMode: row.delivery_mode,
    meetings: row.meeting_times.map((item) => ({
      weekday: item.weekday, start: timeString(item.start_time), end: timeString(item.end_time),
    })),
  }
}

function term(row: Prisma.termsGetPayload<{ select: typeof termSelect }>) {
  return {
    id: row.term_id.toString(), name: row.term_name,
    startsOn: row.start_date?.toISOString().slice(0, 10) ?? null, endsOn: row.end_date?.toISOString().slice(0, 10) ?? null,
  }
}

function plan(row: Prisma.semester_plansGetPayload<{ select: typeof planSelect }>) {
  const courses = row.planned_courses.map(({ course_offerings }) => offering(course_offerings))
  return { id: row.plan_id.toString(), name: row.plan_name, term: term(row.terms), courses,
    totalCredits: Number(courses.reduce((total, item) => total + item.credits, 0).toFixed(1)) }
}

export async function lockProfile(tx: Prisma.TransactionClient, userId: bigint) {
  const result = await tx.$queryRaw<{ user_id: bigint }[]>`SELECT user_id FROM student_profiles WHERE user_id = ${userId} FOR UPDATE`
  if (!result.length) missing('Student profile not found.')
}

export async function planningData(db: PrismaClient, userId: bigint) {
  const row = await db.student_profiles.findUnique({
    where: { user_id: userId }, select: {
      recorded_completed_credits: true, recorded_required_credits: true,
      programs: { select: { program_name: true, required_credits: true,
        program_courses: { select: { requirement_type: true,
          courses: { select: { course_id: true, course_code: true, title: true, credits: true } } } } } },
      course_history: { select: { course_id: true, course_code_snapshot: true, course_title_snapshot: true, completion_status: true,
        earned_credits: true, courses: { select: { course_code: true, title: true, credits: true } }, terms: { select: termSelect } } },
      semester_plans: { select: planSelect, orderBy: { plan_id: 'asc' } },
    },
  })
  if (!row) missing('Student profile not found.')
  const plans = row.semester_plans.map(plan)
  const completed = row.course_history.filter((entry) => ['completed', 'transferred'].includes(entry.completion_status))
  const current = row.course_history.filter((entry) => entry.completion_status === 'in_progress')
  const keys = (items: typeof completed) => new Set(items.flatMap((entry) => [
    ...(entry.course_id ? [`id:${entry.course_id}`] : []),
    normalizeCourseCode(entry.courses?.course_code ?? entry.course_code_snapshot),
  ]).filter(Boolean))
  const completeKeys = keys(completed)
  const currentKeys = keys(current)
  const plannedIds = new Set(plans.flatMap(({ courses }) => courses.map(({ courseId }) => courseId)))
  const requirements = (row.programs?.program_courses ?? []).map(({ courses, requirement_type }) => {
    const code = courses.course_code ?? `course-${courses.course_id}`
    const has = (set: Set<string>) => set.has(`id:${courses.course_id}`) || set.has(normalizeCourseCode(code))
    return { id: courses.course_id.toString(), code, title: courses.title, credits: courses.credits.toNumber(),
      category: requirement_type, prerequisites: [], status: has(completeKeys) ? 'completed' : has(currentKeys) ? 'in_progress'
        : plannedIds.has(courses.course_id.toString()) ? 'planned' : 'remaining' }
  })
  const required = requirements.filter((item) => item.category === 'required')
  const progress = calculateProgress({ requiredCourses: required, completedCourses: required.filter((item) => item.status === 'completed').map((item) => item.code) })
  return {
    program: row.programs?.program_name ?? null, requirementsSource: row.programs ? 'GradPath program requirements' : null,
    progress: {
      ...progress, percentage: required.length ? progress.percentage : null,
      creditsCompleted: row.recorded_completed_credits?.toNumber() ?? completed.reduce((total, item) => total + item.earned_credits.toNumber(), 0),
      creditsRequired: (row.recorded_required_credits ?? row.programs?.required_credits)?.toNumber() ?? null,
    },
    requirements: requirements.map(({ prerequisites: _prerequisites, ...item }) => item),
    currentSchedule: current.map((item) => ({
      courseId: item.course_id?.toString() ?? null, code: item.courses?.course_code ?? item.course_code_snapshot,
      title: item.courses?.title ?? item.course_title_snapshot, credits: item.courses?.credits.toNumber() ?? null,
      term: item.terms ? term(item.terms) : null,
    })),
    plans,
  }
}

export async function plannerRoutes(
  db: PrismaClient, identity: AccountIdentity, url: URL, request: IncomingMessage, response: ServerResponse,
) {
  role(identity, 'student')
  if (url.pathname === '/api/planner') {
    method(request, response, 'GET')
    return send(response, await planningData(db, identity.userId))
  }
  if (url.pathname === '/api/planner/offerings') {
    method(request, response, 'GET')
    const termId = url.searchParams.get('termId')
    const rows = await db.terms.findMany({
      where: { ...(termId && { term_id: id(termId) }), OR: [{ end_date: null }, { end_date: { gte: new Date(new Date().toISOString().slice(0, 10)) } }] },
      select: { ...termSelect, course_offerings: {
        where: { courses: { publication_status: 'published' } }, select: offeringSelect,
        orderBy: { offering_id: 'asc' }, take: 100,
      } }, take: 30, orderBy: [{ start_date: 'asc' }, { term_id: 'asc' }],
    })
    return send(response, { terms: rows.map((row) => ({ ...term(row), offerings: row.course_offerings.map(offering) })) })
  }
  const match = /^\/api\/planner\/plans\/([^/]+)$/.exec(url.pathname)
  if (!match) missing()
  method(request, response, 'PUT', 'DELETE')
  const termId = id(match[1])
  const remove = request.method === 'DELETE'
  const input = remove ? {} : await body(request, 'name', 'offeringIds')
  const name = input.name === undefined ? 'My Schedule' : text(input.name, 'name', 1, 120)
  const values = input.offeringIds
  if (!remove && (!Array.isArray(values) || values.length > 20)) invalid('offeringIds', 'Send up to 20 offering IDs.')
  const ids = Array.isArray(values) ? values.map(id) : []
  if (new Set(ids).size !== ids.length) invalid('offeringIds', 'Select each offering only once.')
  const saved = await db.$transaction(async (tx) => {
    await lockProfile(tx, identity.userId)
    const where = { student_user_id: identity.userId, term_id: termId }
    if (remove) {
      await tx.semester_plans.deleteMany({ where })
      return null
    }
    const target = await tx.terms.findUnique({ where: { term_id: termId }, select: termSelect })
    if (!target) missing('Term not found.')
    if (target.start_date && target.start_date.toISOString().slice(0, 10) < new Date().toISOString().slice(0, 10)) {
      invalid('termId', 'Choose an upcoming term.')
    }
    const rows = await tx.course_offerings.findMany({
      where: { offering_id: { in: ids }, term_id: termId, courses: { publication_status: 'published' } },
      select: { course_id: true },
    })
    if (rows.length !== ids.length) invalid('offeringIds', 'Choose published offerings in this term.')
    const courseIds = rows.map((row) => row.course_id)
    if (new Set(courseIds).size !== courseIds.length) throw new ProfileError(409, 'CONFLICT', 'Select one section per course.')
    const existing = await tx.semester_plans.findMany({ where, orderBy: { plan_id: 'asc' }, select: { plan_id: true } })
    if (existing.length > 1) throw new ProfileError(409, 'CONFLICT', 'Multiple legacy plans exist for this term. Review them before replacing the plan.')
    const [first] = existing
    const data = { plan_name: name, planned_courses: { create: ids.map((offering_id) => ({ offering_id })) } }
    if (first) {
      await tx.planned_courses.deleteMany({ where: { plan_id: first.plan_id } })
      return tx.semester_plans.update({ where: { plan_id: first.plan_id }, data, select: planSelect })
    }
    return tx.semester_plans.create({ data: { ...where, ...data }, select: planSelect })
  })
  if (saved) return send(response, plan(saved))
  response.writeHead(204).end()
}

const time = (value: unknown, field: string) => {
  if (typeof value !== 'string' || !/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(value)) invalid(field, 'Use a 24-hour HH:mm time.')
  return new Date(`1970-01-01T${value}:00Z`)
}

export async function preferencesRoutes(
  db: PrismaClient, identity: AccountIdentity, request: IncomingMessage, response: ServerResponse,
) {
  role(identity, 'student')
  method(request, response, 'GET', 'PUT')
  const userId = identity.userId
  const read = async (tx: Prisma.TransactionClient) => {
    const profile = await tx.student_profiles.findUnique({ where: { user_id: userId }, select: {
      profile_preferences: true, weekly_time_preferences: { orderBy: [{ weekday: 'asc' }, { start_time: 'asc' }] },
    } })
    if (!profile) missing('Student profile not found.')
    return {
      workStatus: profile.profile_preferences?.work_status ?? null, notes: profile.profile_preferences?.schedule_notes ?? null,
      preferredStart: timeString(profile.profile_preferences?.preferred_start_time ?? null),
      preferredEnd: timeString(profile.profile_preferences?.preferred_end_time ?? null),
      windows: profile.weekly_time_preferences.map((row) => ({
        weekday: row.weekday, start: timeString(row.start_time), end: timeString(row.end_time),
        type: row.preference_type, notes: row.notes,
      })),
    }
  }
  if (request.method === 'GET') return send(response, await read(db))
  const input = await body(request, 'workStatus', 'notes', 'preferredStart', 'preferredEnd', 'windows')
  const start = input.preferredStart == null ? null : time(input.preferredStart, 'preferredStart')
  const end = input.preferredEnd == null ? null : time(input.preferredEnd, 'preferredEnd')
  if ((start === null) !== (end === null) || (start && end && start >= end)) invalid('preferredEnd', 'Supply an end time after the start time.')
  const windows = input.windows ?? []
  if (!Array.isArray(windows) || windows.length > 28) invalid('windows', 'Send at most 28 weekly windows.')
  const data = windows.map((value, index) => {
    const key = `windows.${index}`
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).some((entry) => !['weekday', 'start', 'end', 'type', 'notes'].includes(entry))) invalid(key, 'Send a valid weekly window.')
    const { weekday, start: from, end: to, type, notes } = value
    if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) invalid(`${key}.weekday`, 'Use 1 (Monday) through 7 (Sunday).')
    if (type !== 'preferred_class' && type !== 'work' && type !== 'unavailable') invalid(`${key}.type`, 'Use preferred_class, work or unavailable.')
    const start_time = time(from, `${key}.start`)
    const end_time = time(to, `${key}.end`)
    if (start_time >= end_time) invalid(`${key}.end`, 'Use an end time after the start time.')
    return { student_user_id: userId, weekday, start_time, end_time, preference_type: type,
      notes: notes == null ? null : text(notes, `${key}.notes`, 0, 255) }
  })
  const prefs = {
    preferred_start_time: start, preferred_end_time: end,
    work_status: input.workStatus == null ? null : text(input.workStatus, 'workStatus', 0, 60),
    schedule_notes: input.notes == null ? null : text(input.notes, 'notes', 0, 255),
  }
  const result = await db.$transaction(async (tx) => {
    await lockProfile(tx, userId)
    await tx.profile_preferences.upsert({ where: { user_id: userId }, create: { user_id: userId, ...prefs }, update: prefs, select: { user_id: true } })
    await tx.weekly_time_preferences.deleteMany({ where: { student_user_id: userId } })
    if (data.length) await tx.weekly_time_preferences.createMany({ data })
    return read(tx)
  })
  return send(response, result)
}

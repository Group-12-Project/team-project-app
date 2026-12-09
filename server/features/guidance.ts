import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AccountIdentity } from '../auth/session.ts'
import type { Prisma, PrismaClient } from '../generated/prisma/client.ts'
import { getNextCourses, normalizeCourseCode } from '../../src/services/pathwayService.js'
import { body, id, invalid, method, missing, role, send, text } from './http.ts'
import { lockProfile } from './planner.ts'

const goalKinds = { academicGoal: 'academic', specializationGoal: 'specialization' } as const
const goalSelect = { career_goal: true,
  profile_goals: { select: { kind: true, description: true, is_primary: true } },
} as const

function serializeGoals(row: { career_goal: string | null; profile_goals: {
  kind: string; description: string; is_primary: boolean
}[] }) {
  const primary = new Map(row.profile_goals.filter((goal) => goal.is_primary).map((goal) => [goal.kind, goal.description]))
  return { academicGoal: primary.get('academic') ?? null, specializationGoal: primary.get('specialization') ?? null,
    careerGoal: row.career_goal }
}

export async function goalsRoutes(
  db: PrismaClient, identity: AccountIdentity, request: IncomingMessage, response: ServerResponse,
) {
  role(identity, 'student')
  method(request, response, 'GET', 'PATCH')
  const userId = identity.userId
  const selectGoals = async (tx: Prisma.TransactionClient) => {
    const row = await tx.student_profiles.findUnique({ where: { user_id: userId }, select: goalSelect })
    if (!row) missing('Student profile not found.')
    return serializeGoals(row)
  }
  if (request.method === 'GET') return send(response, await selectGoals(db))
  const input = await body(request, ...Object.keys(goalKinds), 'careerGoal')
  if (!Object.keys(input).length) invalid('goals', 'Send at least one goal.')
  const goals = await db.$transaction(async (tx) => {
    await lockProfile(tx, userId)
    const current = await selectGoals(tx)
    const changedFields: string[] = []
    for (const key of Object.keys(current) as (keyof typeof current)[]) {
      if (!Object.hasOwn(input, key)) continue
      const value = input[key] === null ? null : text(input[key], key, 3, 300)
      if (current[key] === value) continue
      changedFields.push(key)
      if (key === 'careerGoal') {
        await tx.student_profiles.update({ where: { user_id: userId },
          data: { career_goal: value }, select: { user_id: true } })
        continue
      }
      const where = { student_user_id: userId, kind: goalKinds[key], is_primary: true }
      if (value === null) {
        await tx.profile_goals.deleteMany({ where })
      } else {
        const updated = await tx.profile_goals.updateMany({ where, data: { description: value } })
        if (!updated.count) await tx.profile_goals.create({ data: { ...where, description: value }, select: { goal_id: true } })
      }
    }
    if (changedFields.length) await tx.profile_change_events.create({ data: {
      profile_user_id: userId, actor_user_id: userId, changed_fields: changedFields,
    }, select: { id: true } })
    return selectGoals(tx)
  })
  return send(response, goals)
}

function tokens(value: string) {
  return new Set(value.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)?.filter((word) =>
    !['the', 'and', 'for', 'with', 'from', 'into', 'that', 'this', 'want', 'learn', 'work', 'course'].includes(word)) ?? [])
}

export async function recommendations(db: PrismaClient, identity: AccountIdentity, response: ServerResponse) {
  role(identity, 'student')
  const result = await db.$transaction(async (tx) => {
    const profile = await tx.student_profiles.findUnique({ where: { user_id: identity.userId }, select: {
      ...goalSelect, program_id: true,
      profile_interests: { select: { interest_name: true } },
      course_history: { where: { completion_status: { in: ['completed', 'transferred', 'in_progress'] } },
        select: { course_id: true, course_code_snapshot: true, completion_status: true, courses: { select: { course_code: true } } } },
    } })
    if (!profile) missing('Student profile not found.')
    const courses = await tx.courses.findMany({
      where: { publication_status: 'published' }, orderBy: [{ course_code: 'asc' }, { course_id: 'asc' }],
      select: {
        course_id: true, course_code: true, title: true, credits: true, description: true, learning_outcomes: true,
        program_courses: { where: { program_id: profile.program_id ?? -1n }, select: { requirement_type: true } },
        course_skills: { select: { skills: { select: { skill_name: true } } } },
        course_prerequisites_course_prerequisites_course_idTocourses: {
          select: { courses_course_prerequisites_prerequisite_course_idTocourses: { select: { course_id: true, course_code: true } } },
        },
      },
    })
    const done = profile.course_history.filter((item) => item.completion_status !== 'in_progress')
    const codes = new Set(done.map((item) => normalizeCourseCode(item.courses?.course_code ?? item.course_code_snapshot)).filter(Boolean))
    const doneIds = new Set(done.map((item) => item.course_id))
    const existingIds = new Set(profile.course_history.map((item) => item.course_id))
    const existingCodes = new Set(profile.course_history.map((item) => normalizeCourseCode(item.courses?.course_code ?? item.course_code_snapshot)).filter(Boolean))
    const goals = [
      ...Object.entries(serializeGoals(profile)),
      ...profile.profile_goals.filter((goal) => !goal.is_primary).map((goal) => [`${goal.kind}Goal`, goal.description] as const),
    ]
    const interestTokens = profile.profile_interests.map(({ interest_name }) => [interest_name, tokens(interest_name)] as const)
    const candidates = courses.filter((course) => !existingIds.has(course.course_id) &&
      !existingCodes.has(normalizeCourseCode(course.course_code))).flatMap((course) => {
      const topics = tokens([course.title, course.description, course.learning_outcomes,
        ...course.course_skills.map(({ skills }) => skills.skill_name)].filter(Boolean).join(' '))
      const matches = (words: Set<string>) => [...words].some((word) => topics.has(word))
      const interestMatches = interestTokens.filter(([, words]) => matches(words)).map(([interest]) => interest)
      const goalMatches = [...new Set(goals.filter(([, value]) => value && matches(tokens(value)))
        .map(([key]) => key as keyof ReturnType<typeof serializeGoals>))]
      const requirement = course.program_courses[0]?.requirement_type
      const reasons = [
        ...(requirement ? [requirement === 'required' ? 'Fulfills a remaining required course.' : 'Matches an elective in your program.'] : []),
        ...interestMatches.map((name) => `Matches your interest in ${name}.`),
        ...goalMatches.map((goal) => ({ academicGoal: 'Matches your academic goal.',
          specializationGoal: 'Matches your specialization goal.', careerGoal: 'Matches your career goal.' })[goal]),
      ]
      if (!reasons.length) return []
      const prerequisites = course.course_prerequisites_course_prerequisites_course_idTocourses.map((item) => {
        const prerequisite = item.courses_course_prerequisites_prerequisite_course_idTocourses
        return doneIds.has(prerequisite.course_id) || codes.has(normalizeCourseCode(prerequisite.course_code))
          ? null : `unmet-${prerequisite.course_id}`
      }).filter((item): item is string => item !== null)
      return [{
        id: course.course_id.toString(), code: `course-${course.course_id}`, displayCode: course.course_code,
        title: course.title, credits: course.credits.toNumber(), category: requirement ?? 'interest',
        score: (requirement === 'required' ? 4 : requirement ? 2 : 0) + interestMatches.length + goalMatches.length,
        prerequisites, reasons,
      }]
    }).sort((left, right) => right.score - left.score)
    const byCode = new Map(candidates.map((item) => [item.code, item]))
    return getNextCourses({ requiredCourses: candidates, completedCourses: [], limit: 12 }).map((item) => {
      const course = byCode.get(item.code)!
      return { id: course.id, code: course.displayCode, title: course.title, credits: course.credits, reasons: course.reasons }
    })
  }, { isolationLevel: 'RepeatableRead' })
  return send(response, { recommendations: result,
    guidance: result.length ? 'Planning guidance. Verify prerequisites, offerings and program requirements before enrolling.'
      : 'Add a goal or interests, or review your program and prerequisites to find eligible courses.',
  })
}

export async function skillsRoutes(db: PrismaClient, url: URL, request: IncomingMessage, response: ServerResponse) {
  method(request, response, 'GET')
  const match = /^\/api\/skills\/([^/]+)$/.exec(url.pathname)
  if (url.pathname !== '/api/skills' && !match) missing()
  const q = text(url.searchParams.get('q') ?? '', 'q', 0, 120)
  const category = text(url.searchParams.get('category') ?? '', 'category', 0, 120)
  const rows = await db.skills.findMany({
    where: {
      ...(match && { skill_id: id(match[1]) }),
      ...(category && { category: { equals: category, mode: 'insensitive' } }),
      ...(q && { OR: [{ skill_name: { contains: q, mode: 'insensitive' } }, { description: { contains: q, mode: 'insensitive' } }] }),
    },
    orderBy: { skill_name: 'asc' }, take: 50,
    select: { skill_id: true, skill_name: true, category: true, description: true, next_step: true, resource_url: true, career_opportunities: {
      where: { publication_status: 'published' }, take: 12, orderBy: { opportunity_id: 'asc' },
      select: { title: true, summary: true, next_action: true, resource_url: true },
    } },
  })
  const skills = rows.map((row) => ({ id: row.skill_id.toString(), name: row.skill_name, category: row.category, description: row.description,
    resources: [
      ...(row.next_step || row.resource_url ? [{ title: row.skill_name, summary: null, nextAction: row.next_step,
        url: row.resource_url && /^https:\/\//i.test(row.resource_url) ? row.resource_url : null }] : []),
      ...row.career_opportunities.map((item) => ({ title: item.title, summary: item.summary,
        nextAction: item.next_action, url: item.resource_url && /^https?:\/\//i.test(item.resource_url) ? item.resource_url : null })),
    ],
  }))
  if (match) {
    if (!skills.length) missing('Skill not found.')
    return send(response, skills[0])
  }
  return send(response, { skills, guidance: skills.length ? null : 'Try another keyword or remove the category filter.' })
}

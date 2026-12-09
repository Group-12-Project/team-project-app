import { calculateProgress, generateSemesterPlan, getNextCourses, normalizeCourseCode } from './pathwayService.js'

function byCourseCode(values) {
  return new Set(values.map(normalizeCourseCode))
}

export function progressFor(data) {
  const completed = data.history.filter(({ status }) => status === 'completed' || status === 'transferred')
  const completedCodes = completed.map(({ code }) => code).filter(Boolean)
  const completedSet = byCourseCode(completedCodes)
  const currentSet = byCourseCode(data.history.filter(({ status }) => status === 'in_progress').map(({ code }) => code))
  const plannedSet = byCourseCode(data.plans.filter(({ term }) => term.start && term.start > data.today)
    .flatMap(({ offerings }) => offerings.map(({ course }) => course.code)))
  const core = data.requirements.filter(({ category }) => category === 'required')
  return {
    creditTotal: data.completedCredits ?? completed.reduce((sum, course) => sum + course.credits, 0),
    completedCodes,
    summary: calculateProgress({ completedCourses: completedCodes, requiredCourses: core }),
    requirements: data.requirements.map((course) => {
      const code = normalizeCourseCode(course.code)
      const status = completedSet.has(code) ? 'Completed' : currentSet.has(code) ? 'In progress' :
        plannedSet.has(code) ? 'Planned' : 'Remaining'
      return { ...course, status }
    }),
  }
}

export function suggestedPlan(data, completedCodes) {
  const offered = new Set(data.offerings.map((offering) => offering.course.id))
  const inProgress = byCourseCode(data.history.filter(({ status }) => status === 'in_progress').map(({ code }) => code))
  return generateSemesterPlan({
    completedCourses: completedCodes,
    requiredCourses: data.requirements.filter((course) => course.category === 'required' && offered.has(course.id) &&
      !inProgress.has(normalizeCourseCode(course.code))),
  })
}

const stop = new Set(['want', 'would', 'learn', 'with', 'that', 'this', 'from', 'about', 'course', 'courses', 'graduate', 'program', 'more', 'have', 'work'])
function words(value) {
  return (value?.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []).filter((word) => !stop.has(word))
}

export function recommended(data) {
  const { completedCodes, requirements } = progressFor(data)
  const remaining = new Set(requirements.filter((course) => course.status === 'Remaining' && course.category === 'required').map((course) => course.id))
  const unavailable = byCourseCode(data.history.filter(({ status }) => status === 'in_progress').map(({ code }) => code))
  const offered = new Map(data.offerings.map(({ course }) => [normalizeCourseCode(course.code), course]))
  const eligible = getNextCourses({
    completedCourses: completedCodes, requiredCourses: [...offered.values()], limit: offered.size,
  })
  const inputs = [
    ...data.goals.map((goal) => ({ value: goal.description, reason: `Matches your ${goal.kind} goal` })),
    ...(data.careerGoal ? [{ value: data.careerGoal, reason: 'Matches your profile goal' }] : []),
    ...data.interests.map((value) => ({ value, reason: 'Matches your interest' })),
    ...(data.specialization ? [{ value: data.specialization, reason: 'Matches your specialization' }] : []),
  ]
  return eligible.filter(({ code }) => !unavailable.has(normalizeCourseCode(code))).map(({ code }) => {
    const course = offered.get(normalizeCourseCode(code))
    const terms = new Set(words(`${course.title} ${course.description ?? ''}`))
    const reasons = inputs.filter((input) => words(input.value).some((word) => terms.has(word)))
      .map(({ reason, value }) => `${reason}: ${value}`)
    const required = remaining.has(course.id)
    return { ...course, score: reasons.length * 2 + Number(required),
      reasons: [...(required ? ['Covers a remaining program requirement'] : []), ...reasons] }
  }).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score || a.code.localeCompare(b.code)).slice(0, 6)
}

export function preferenceFit(offering, preference) {
  if (!preference.start || !preference.end) return 'Set a preferred time in Preferences'
  if (!offering.meetings.length) return 'Meeting times unavailable'
  return offering.meetings.every(({ start, end }) => start >= preference.start && end <= preference.end)
    ? 'Fits preferred hours' : 'Outside preferred hours'
}

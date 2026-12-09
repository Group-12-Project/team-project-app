import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import 'dotenv/config'
import { startBackend } from '../server/app.ts'
import { demoAccounts } from '../server/auth/accounts.ts'
import { hashPassword } from '../server/auth/password.ts'
import { createPrismaClient } from '../server/client.ts'
import { seedDevelopmentProfile } from '../prisma/seedProfile.ts'
import { seedFullApp } from '../prisma/seedFullApp.ts'
// @ts-expect-error The shared test database guard is plain JavaScript.
import { isolatedTestUrl } from './database-target.mjs'

const ownerUrl = isolatedTestUrl(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL)
const runtimeUrl = new URL(isolatedTestUrl(process.env.SPRINT3_TEST_RUNTIME_URL, process.env.DATABASE_URL))
assert.equal(runtimeUrl.host, new URL(ownerUrl).host)
assert.equal(runtimeUrl.pathname, new URL(ownerUrl).pathname)
assert.equal(runtimeUrl.username, 'gradpath_runtime')
const owner = createPrismaClient(ownerUrl)
const runtime = createPrismaClient(runtimeUrl.href)
const server = startBackend(runtime, 0, '127.0.0.1', { sessions: { secureCookies: false } })
try {
  await once(server, 'listening')
  const address = server.address()
  assert(address && typeof address !== 'string')
  const base = `http://127.0.0.1:${address.port}`
  const password = randomBytes(24).toString('base64url')
  const hash = await hashPassword(password)
  const suffix = randomBytes(5).toString('hex')
  await seedDevelopmentProfile(owner, demoAccounts[0], hash)
  await seedDevelopmentProfile(owner, demoAccounts[1], hash)
  const advisor = await owner.users.create({ data: {
    full_name: 'Fictional Advisor', university_email: `advisor-${suffix}@example.invalid`,
    role: 'advisor', account_status: 'active', password_hash: hash,
  } })
  const moderator = await owner.users.create({ data: {
    full_name: 'Fictional Moderator', university_email: `moderator-${suffix}@example.invalid`,
    role: 'admin', account_status: 'active', password_hash: hash,
  } })
  for (const item of demoAccounts) await owner.advisor_assignments.create({ data: {
    advisor_user_id: advisor.id, student_user_id: item.userId, assigned_at: new Date(0),
    // Use a past whole second so PostgreSQL timestamp(0) cannot round the end into the future.
    ...(item === demoAccounts[1] && { ended_at: new Date('2000-01-01T00:00:00Z') }),
  } })
  const seed = await seedFullApp(owner)
  type Session = { cookie: string; context: string }
  async function request(path: string, session?: Session, method = 'GET', data?: unknown, expected = 200) {
    const response = await fetch(base + path, { method, headers: {
      ...(session && { cookie: session.cookie, 'X-GradPath-Edit-Context': session.context }),
      ...(data !== undefined && { 'Content-Type': 'application/json' }),
    }, body: data === undefined ? undefined : JSON.stringify(data) })
    const result = response.status === 204 ? null : await response.json()
    assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(result)}`)
    return { result, response }
  }
  async function signIn(email: string) {
    const { response } = await request('/api/auth/sign-in', undefined, 'POST', { email, password })
    return { cookie: response.headers.get('Set-Cookie')!.split(';')[0],
      context: response.headers.get('X-GradPath-Edit-Context')! }
  }

  const first = await signIn(demoAccounts[0].email)
  const second = await signIn(demoAccounts[1].email)
  const advisorSession = await signIn(advisor.university_email)
  const moderatorSession = await signIn(moderator.university_email)
  async function approveReview(reviewId: string) {
    const queue = (await request('/api/product/moderation', moderatorSession)).result.reviews
    const item = queue.find((entry: { id: string }) => entry.id === reviewId)
    assert(item)
    await request(`/api/product/moderation/${reviewId}`, moderatorSession, 'PATCH', {
      status: 'approved', version: item.version,
    }, 204)
  }
  const advisorPath = '/api/advisor/students'
  await request(advisorPath, undefined, 'GET', undefined, 401)
  await request(advisorPath, first, 'GET', undefined, 403)
  await request('/api/profile', advisorSession, 'GET', undefined, 403)
  const assigned = (await request(`${advisorPath}?q=demo.student%40example.invalid`, advisorSession)).result.students
  assert.deepEqual(assigned.map((item: { id: string }) => item.id), [demoAccounts[0].userId.toString()])
  const endedPath = `${advisorPath}/${demoAccounts[1].userId}`
  await request(endedPath, advisorSession, 'GET', undefined, 404)
  await request(endedPath, advisorSession, 'PATCH', { preferredName: 'Forbidden' }, 404)
  await request(advisorPath, advisorSession, 'POST', { fullName: 'Invalid', email: 'malformed' }, 422)
  const created = (await request(advisorPath, advisorSession, 'POST', {
    fullName: 'Incoming Student', email: `student-${suffix}@example.invalid`, studentStatus: 'Prospective student',
  }, 201)).result
  assert.equal(created.accountStatus, 'pending')
  const createdPath = `${advisorPath}/${created.id}`
  await request(createdPath, advisorSession, 'PATCH', { gpa: '4.0' }, 400)
  await request(createdPath, advisorSession, 'PATCH', { preferredName: 'Advised Student', academicInterests: ['Accessibility'] })
  const inspected = (await request(createdPath, await signIn(advisor.university_email))).result
  assert.equal(inspected.preferredName, 'Advised Student')
  assert.equal(inspected.history[0].actorId, advisor.id.toString())
  assert.equal(inspected.history[0].actorRole, 'advisor')
  assert.deepEqual(inspected.planning.plans, [])
  const productStudent = (await request(`/api/product/advising/${created.id}`, advisorSession)).result
  assert.equal(productStudent.preferredName, 'Advised Student')
  assert(productStudent.events.some((event: { fields: string[] }) => event.fields.includes('academicInterests')))
  await request('/api/advisor/profile', advisorSession, 'PATCH', { fullName: 'Revised Advisor' })
  assert.equal((await request('/api/advisor/profile', advisorSession)).result.fullName, 'Revised Advisor')
  await owner.users.update({ where: { id: BigInt(created.id) }, data: { account_status: 'active', password_hash: hash } })
  const prospective = await signIn(created.email)
  const profile = (await request('/api/student/profile', prospective)).result
  assert.equal(profile.graduateProgram, null)
  assert.equal(profile.studentStatus, 'Prospective student')
  await request('/api/student/profile', prospective, 'PATCH', { careerGoal: 'Build accessible applications.' })
  assert.equal((await request('/api/student/profile', prospective)).result.careerGoal, 'Build accessible applications.')
  await request('/api/student/profile', prospective, 'PATCH', { studentStatus: 'Alumni' }, 400)

  const course = `/api/courses/${seed.completed.course_id}`
  const ratings = { rating: 5, workload: 4, difficulty: 3, reading: 2, testing: 1, groupWork: 4, text: 'Helpful fictional course review.' }
  assert.equal((await request('/api/courses?q=accessibility', first)).result.courses[0].id, seed.next.course_id.toString())
  await request(`/api/courses/compare?ids=${seed.completed.course_id},${seed.next.course_id}`, first)
  assert.equal((await request(course, first)).result.community.average, null)
  await request(course + '/my-review', prospective, 'PUT', ratings, 403)
  await request(course + '/my-review', first, 'PUT', { ...ratings, rating: 6 }, 422)
  const draft = (await request(course + '/my-review', first, 'PUT', ratings)).result.review
  assert(!(await request('/api/product/moderation', moderatorSession)).result.reviews.some((item: { id: string }) => item.id === draft.id))
  assert.equal((await request(course, second)).result.community.count, 0)
  const submitted = (await request(course + '/my-review', first, 'PUT', { ...ratings, publish: true })).result.review
  assert.equal((await request(course, second)).result.community.count, 0)
  await request('/api/product/moderation', first, 'GET', undefined, 403)
  await approveReview(submitted.id)
  const published = await request(course + '/my-review', await signIn(demoAccounts[0].email))
  assert.equal(published.result.review.status, 'approved')
  assert.equal((await request(`/api/product/reviews/${seed.completed.course_id}`, first)).result.review.id, submitted.id)
  const aggregate = (await request(course, second)).result.community
  assert.equal(aggregate.count, 1)
  assert.equal(aggregate.average, 5)
  const productCourse = (await request(`/api/product/courses/${seed.completed.course_id}`, second)).result
  assert.equal(productCourse.averages.rating, aggregate.average)
  assert.equal(productCourse.reviewCount, aggregate.count)
  assert.deepEqual(Object.values(aggregate.ratings).map((item) => (item as { average: number }).average), [4, 3, 2, 1, 4])
  assert.equal((await request(course + '/reviews', second)).result.reviews.length, 1)
  assert.equal((await request(course + '/my-review', second)).result.review, null)
  await request(course + '/my-review', second, 'PUT', { ...ratings, authorId: demoAccounts[0].userId.toString() }, 400)

  await owner.student_profiles.update({ where: { user_id: demoAccounts[1].userId }, data: { student_status: 'Alumni' } })
  const secondReview = (await request(course + '/my-review', second, 'PUT', {
    ...ratings, rating: 3, workload: 2, difficulty: 5, reading: 4, testing: 3, groupWork: 2, publish: true,
  })).result.review
  await approveReview(secondReview.id)
  const both = (await request(course, first)).result.community
  assert.equal(both.count, 2)
  assert.equal(both.average, 4)
  assert.deepEqual(Object.values(both.ratings).map((item) => (item as { average: number }).average), [3, 4, 3, 2, 3])
  const alumniReview = (await request(course + '/reviews', first)).result.reviews.find((item: { alumni: boolean }) => item.alumni)
  assert(alumniReview && !('authorId' in alumniReview))

  await owner.course_history.create({ data: {
    student_user_id: demoAccounts[0].userId, course_id: seed.other.course_id, term_id: seed.term.term_id,
    completion_status: 'in_progress',
  } })
  const planner = '/api/planner'
  const term = `${planner}/plans/${seed.term.term_id}`
  const [sectionA, sectionB] = seed.offerings.map(({ offering_id }) => offering_id.toString())
  await request(`${planner}/offerings?termId=${seed.term.term_id}`, first)
  await request(term, first, 'PUT', { offeringIds: [sectionA, sectionB] }, 409)
  await request(term, first, 'PUT', { offeringIds: [sectionA, sectionA] }, 422)
  const saved = (await request(term, first, 'PUT', { name: 'Fall plan', offeringIds: [sectionA] })).result
  assert.equal(saved.totalCredits, 3)
  const plan = (await request(planner, await signIn(demoAccounts[0].email))).result
  assert.equal(plan.plans[0].name, 'Fall plan')
  assert.equal(plan.currentSchedule[0].courseId, seed.other.course_id.toString())
  assert(plan.requirements.some((item: { id: string; status: string }) =>
    item.id === seed.other.course_id.toString() && item.status === 'in_progress'))
  assert(plan.requirements.some((item: { id: string; status: string }) =>
    item.id === seed.next.course_id.toString() && item.status === 'planned'))
  assert.deepEqual((await request(planner, second)).result.plans, [])
  await request(term, second, 'DELETE', undefined, 204)
  assert.equal((await request(planner, first)).result.plans.length, 1)
  await request(term, first, 'PUT', { offeringIds: [] })
  assert.equal((await request(planner, first)).result.plans[0].totalCredits, 0)

  const preferences = { workStatus: 'Part-time', notes: 'Evening classes', preferredStart: '18:00', preferredEnd: '21:00',
    windows: [{ weekday: 2, start: '18:30', end: '20:30', type: 'preferred_class' }] }
  await request('/api/preferences', first, 'PUT', { ...preferences, preferredEnd: '17:00' }, 422)
  await request('/api/preferences', first, 'PUT', preferences)
  assert.equal((await request('/api/preferences', await signIn(demoAccounts[0].email))).result.windows[0].start, '18:30')
  assert.deepEqual((await request('/api/preferences', second)).result.windows, [])
  await request('/api/preferences', advisorSession, 'GET', undefined, 403)

  await request('/api/goals', first, 'PATCH', { academicGoal: 'Study accessibility', specializationGoal: 'Accessible software' })
  const goals = (await request('/api/goals', await signIn(demoAccounts[0].email))).result
  assert.equal(goals.academicGoal, 'Study accessibility')
  const productPlan = (await request('/api/product/planning', first)).result
  assert(productPlan.goals.some((goal: { description: string }) => goal.description === goals.academicGoal))
  assert.equal(productPlan.preferences.start, '18:00')
  const recommendations = (await request('/api/recommendations', first)).result.recommendations
  assert(recommendations.some((item: { id: string; reasons: string[] }) =>
    item.id === seed.next.course_id.toString() && item.reasons.includes('Matches your academic goal.')))
  assert(!recommendations.some((item: { id: string }) =>
    [seed.completed.course_id.toString(), seed.other.course_id.toString()].includes(item.id)))
  assert(!(await request('/api/recommendations', prospective)).result.recommendations.some((item: { id: string }) =>
    item.id === seed.next.course_id.toString()))
  await request('/api/goals', first, 'PATCH', { academicGoal: null })
  assert.equal((await request('/api/goals', first)).result.academicGoal, null)
  assert.equal((await request('/api/goals', second)).result.specializationGoal, null)
  const skills = (await request('/api/skills?q=interface&category=software%20engineering', first)).result.skills
  assert.equal(skills[0].resources[0].url, 'https://www.w3.org/WAI/fundamentals/')
  assert.equal((await request(`/api/skills/${seed.skill.skill_id}`, first)).result.id, seed.skill.skill_id.toString())
  assert.deepEqual((await request('/api/skills?q=no-result-9876', first)).result.skills, [])
  console.log('Full-app HTTP checks passed: advising, personas, catalog, reviews, planning, preferences, goals, recommendations, and skills.')
} finally {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  await Promise.all([owner.$disconnect(), runtime.$disconnect()])
}

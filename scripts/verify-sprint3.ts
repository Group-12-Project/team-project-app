import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import 'dotenv/config'
import { startBackend } from '../server/app.ts'
import { demoAccounts } from '../server/auth/accounts.ts'
import { hashPassword } from '../server/auth/password.ts'
import { createPrismaClient } from '../server/client.ts'
import { Prisma } from '../server/generated/prisma/client.ts'
import { seedDevelopmentProfile } from '../prisma/seedProfile.ts'
// @ts-expect-error The shared database target guard is plain JavaScript.
import { isolatedTestUrl } from './database-target.mjs'

const adminUrl = isolatedTestUrl(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL)
const runtimeUrl = new URL(isolatedTestUrl(process.env.SPRINT3_TEST_RUNTIME_URL, process.env.DATABASE_URL))
const target = new URL(adminUrl)
assert.equal(runtimeUrl.host, target.host)
assert.equal(runtimeUrl.pathname, target.pathname)
assert.equal(runtimeUrl.username, 'gradpath_runtime')

const admin = createPrismaClient(adminUrl)
const runtime = createPrismaClient(runtimeUrl.toString())
const passwords = demoAccounts.map(() => randomBytes(24).toString('base64url'))
const server = startBackend(runtime, 0, '127.0.0.1', { sessions: { secureCookies: true } })
try {
  await once(server, 'listening')
  const address = server.address()
  assert(address && typeof address !== 'string')
  const base = `http://127.0.0.1:${address.port}`
  const contexts = new Map<string, string>()
  const request = (path: string, method = 'GET', cookie = '', body?: object, origin?: string,
    context: string | null = contexts.get(cookie) ?? null) =>
    fetch(base + path, {
      method,
      headers: {
        ...(cookie && { cookie }),
        ...(body && { 'content-type': 'application/json' }),
        ...(origin && { origin }),
        ...(context !== null && { 'X-GradPath-Edit-Context': context }),
      },
      ...(body && { body: JSON.stringify(body) }),
    })

  // This suite expects a fresh disposable database.
  assert.equal(await admin.profile_change_events.count(), 0)
  for (const [index, account] of demoAccounts.entries()) {
    await seedDevelopmentProfile(admin, account, await hashPassword(passwords[index]))
  }

  for (const path of ['/api/profile', '/api/profile/history']) {
    assert.equal((await request(path)).status, 401)
  }
  assert.equal((await request('/api/profile', 'PATCH', '', { preferredName: 'Signed out' })).status, 401)
  assert.deepEqual(await (await request('/api/auth/session')).json(), { authenticated: false })
  assert.equal((await request('/api/auth/sign-in', 'POST', '', {
    email: demoAccounts[0].email, password: randomBytes(24).toString('hex'),
  })).status, 401)
  assert.equal((await request('/api/auth/sign-in', 'POST', '', {
    email: demoAccounts[0].email, password: passwords[0],
  }, 'https://cross-site.invalid')).status, 403)

  async function signIn(index: number, previous = '') {
    const response = await request('/api/auth/sign-in', 'POST', previous, {
      email: demoAccounts[index].email, password: passwords[index],
    }, base)
    assert.equal(response.status, 200)
    const setCookie = response.headers.get('set-cookie') ?? ''
    for (const flag of ['HttpOnly', 'SameSite=Strict', 'Secure', 'Max-Age=28800', 'Path=/api']) {
      assert(setCookie.includes(flag))
    }
    assert.deepEqual(await response.json(), { authenticated: true })
    const cookie = setCookie.split(';')[0]
    const context = response.headers.get('X-GradPath-Edit-Context')
    assert(context && /^[A-Za-z0-9_-]{43}$/.test(context))
    contexts.set(cookie, context)
    return cookie
  }

  const first = await signIn(0)
  const second = await signIn(1)
  assert.deepEqual(await (await request('/api/auth/session', 'GET', first)).json(), { authenticated: true })
  assert.equal((await request('/api/profile', 'GET', 'gradpath_session=' + 'a'.repeat(43))).status, 401)
  const profile = async (cookie: string) => {
    const response = await request('/api/profile', 'GET', cookie)
    assert.equal(response.status, 200)
    return response.json()
  }
  const history = async (cookie: string) => {
    const response = await request('/api/profile/history', 'GET', cookie)
    assert.equal(response.status, 200)
    return (await response.json()).events
  }

  const before = await profile(first)
  const secondBefore = await profile(second)
  assert.equal(before.id, demoAccounts[0].publicId)
  assert.equal(secondBefore.id, demoAccounts[1].publicId)
  // Model an A editor sending its draft after the browser cookie changed to B in another tab.
  const staleDraft = { preferredName: 'A draft must never change B', academicInterests: ['Private draft'] }
  const staleSave = await request('/api/profile', 'PATCH', second, staleDraft, base, contexts.get(first)!)
  assert.equal(staleSave.status, 409)
  assert.equal((await staleSave.json()).error.code, 'SESSION_CHANGED')
  assert.equal((await request('/api/profile', 'PATCH', second, staleDraft, base, null)).status, 409)
  assert.deepEqual(await profile(first), before)
  const staleSignOut = await request('/api/auth/sign-out', 'POST', second, undefined, base, contexts.get(first)!)
  assert.equal(staleSignOut.status, 409)
  assert.equal((await staleSignOut.json()).error.code, 'SESSION_CHANGED')
  assert.equal(staleSignOut.headers.get('set-cookie'), null)
  assert.deepEqual(await profile(second), secondBefore)
  assert.deepEqual(await history(first), [])
  assert.deepEqual(await history(second), [])
  // Even a replacement session for the same student cannot adopt an old editor.
  const replacement = await signIn(0)
  assert.equal((await request('/api/profile', 'PATCH', replacement, staleDraft, base, contexts.get(first)!)).status, 409)
  assert.deepEqual(await profile(replacement), before)
  assert.deepEqual(await history(replacement), [])
  assert.equal((await request('/api/auth/sign-out', 'POST', replacement, undefined, base)).status, 204)
  assert.equal((await request('/api/profile?id=' + secondBefore.id, 'GET', first)).status, 400)
  assert.equal((await request('/api/profile/history?id=' + secondBefore.id, 'GET', first)).status, 400)
  assert.equal((await request('/api/profile/history', 'DELETE', first)).status, 405)
  assert.equal((await request('/api/profile', 'PATCH', first, { id: secondBefore.id })).status, 400)
  assert.equal((await request('/api/profile', 'PATCH', first, { gpa: '4', preferredName: 'Forbidden' })).status, 400)
  assert.equal((await request('/api/profile', 'PATCH', first, { preferredName: '' })).status, 422)
  assert.equal((await request('/api/profile', 'PATCH', first, { preferredName: 'Forbidden' }, 'https://cross-site.invalid')).status, 403)
  assert.deepEqual(await profile(first), before)
  assert.deepEqual(await history(first), [])

  const patch = { preferredName: 'Updated Student', academicInterests: ['Databases', 'Testing'] }
  const saves = await Promise.all([
    request('/api/profile', 'PATCH', first, patch, base),
    request('/api/profile', 'PATCH', first, patch, base),
  ])
  assert.deepEqual(saves.map(({ status }) => status), [200, 200])
  const events = await history(first)
  assert.equal(events.length, 1)
  assert.deepEqual(events[0].changedFields, ['preferredName', 'academicInterests'])
  assert.deepEqual(Object.keys(events[0]).sort(), ['changedAt', 'changedFields', 'id'])
  assert(Number.isFinite(Date.parse(events[0].changedAt)))
  assert.deepEqual(await profile(second), secondBefore)
  assert.deepEqual(await history(second), [])
  const event = await admin.profile_change_events.findFirstOrThrow()
  assert.equal(event.actor_user_id, demoAccounts[0].userId)
  assert.equal(event.profile_user_id, demoAccounts[0].userId)

  // Force event persistence to fail after the profile write has started.
  await admin.$executeRaw`ALTER TABLE profile_change_events ADD CONSTRAINT verify_reject_career_goal
    CHECK (NOT ('careerGoal' = ANY(changed_fields)))`
  try {
    const saved = await profile(first)
    assert.equal((await request('/api/profile', 'PATCH', first, {
      careerGoal: 'This change must roll back.',
      academicInterests: ['Also roll back'],
    })).status, 500)
    assert.deepEqual(await profile(first), saved)
    assert.deepEqual(await history(first), events)
  } finally {
    await admin.$executeRaw`ALTER TABLE profile_change_events DROP CONSTRAINT verify_reject_career_goal`
  }

  await admin.student_sessions.updateMany({
    where: { user_id: demoAccounts[1].userId },
    data: { expires_at: new Date(0) },
  })
  assert.equal((await request('/api/profile', 'GET', second)).status, 401)
  assert.equal((await request('/api/profile/history', 'GET', second)).status, 401)
  assert.deepEqual(await (await request('/api/auth/session', 'GET', second)).json(), { authenticated: false })

  const rotated = await signIn(0, first)
  assert.equal((await request('/api/profile', 'GET', first)).status, 401)
  assert.equal((await request('/api/auth/sign-out', 'POST', rotated, undefined, 'https://cross-site.invalid')).status, 403)
  assert.equal((await request('/api/profile', 'GET', rotated)).status, 200)
  const logout = await request('/api/auth/sign-out', 'POST', rotated, undefined, base)
  assert.equal(logout.status, 204)
  assert(logout.headers.get('set-cookie')?.includes('Max-Age=0'))
  assert.equal((await request('/api/auth/sign-out', 'POST', '', undefined, base)).status, 204)
  assert.equal((await request('/api/profile/history', 'GET', rotated)).status, 401)

  const active = await signIn(1)
  await admin.users.update({ where: { id: demoAccounts[1].userId }, data: { account_status: 'pending' } })
  try {
    assert.equal((await request('/api/profile', 'GET', active)).status, 401)
  } finally {
    await admin.users.update({ where: { id: demoAccounts[1].userId }, data: { account_status: 'active' } })
  }

  for (const sql of [
    'CREATE TABLE public.verify_forbidden (id integer)',
    'ALTER TABLE student_profiles ADD COLUMN verify_forbidden integer',
    'CREATE ROLE verify_forbidden',
    'SELECT * FROM admin_audit_events',
    'UPDATE student_profiles SET gpa = gpa WHERE false',
    'UPDATE users SET password_hash = NULL WHERE false',
    'UPDATE profile_change_events SET changed_at = CURRENT_TIMESTAMP WHERE false',
    'DELETE FROM profile_change_events WHERE false',
  ]) {
    await assert.rejects(runtime.$executeRawUnsafe(sql), (error: unknown) => {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2010') return false
      const adapterError = error.meta?.driverAdapterError as { cause?: { originalCode?: string } } | undefined
      return adapterError?.cause?.originalCode === '42501'
    })
  }
  console.log('Sprint 3 session, cross-tab stale-save rejection, isolation, profile history, rollback, and runtime permissions checks passed.')
} finally {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  await Promise.all([admin.$disconnect(), runtime.$disconnect()])
}

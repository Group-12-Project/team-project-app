import assert from 'node:assert/strict'
import { execFile, execFileSync, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'
import { seedProductDemo } from '../prisma/seedProduct.ts'
import { seedDevelopmentProfile } from '../prisma/seedProfile.ts'
import { startBackend } from '../server/app.ts'
import { demoAccounts } from '../server/auth/accounts.ts'
import { hashPassword } from '../server/auth/password.ts'
import { createPrismaClient } from '../server/client.ts'

const repo = fileURLToPath(new URL('../', import.meta.url))
const scratch = await mkdtemp(path.join(tmpdir(), 'gp-recovery-'))
const env = { ...process.env }
const localScript = path.join(repo, 'scripts/local-postgres.mjs')
const recoveryScript = path.join(repo, 'scripts/profile-recovery.mjs')
const prismaCli = path.join(repo, 'node_modules/.bin/prisma')
const runtimeVerification = path.join(repo, 'scripts/verify-sprint3.ts')
const recoveryName = 'gradpath_recovery_drill'
const recoveredEdit = { preferredName: 'Recovery drill edit', academicInterests: ['Cybersecurity'] }
const passwords = demoAccounts.map(() => randomBytes(24).toString('base64url'))
let source: ReturnType<typeof createPrismaClient> | undefined
let recovered: ReturnType<typeof createPrismaClient> | undefined
let productRuntime: ReturnType<typeof createPrismaClient> | undefined
const servers: ReturnType<typeof startBackend>[] = []
let stage = 'reserve a loopback port'
let initialized = false

async function api(client: ReturnType<typeof createPrismaClient>) {
  const server = startBackend(client, 0, '127.0.0.1', { sessions: { secureCookies: false } })
  servers.push(server)
  await once(server, 'listening')
  const endpoint = server.address()
  assert(endpoint && typeof endpoint !== 'string')
  const origin = `http://127.0.0.1:${endpoint.port}`
  const contexts = new Map<string, string>()
  const request = async (route: string, status: number, method = 'GET', cookie = '', body?: object) => {
    const response = await fetch(origin + route, {
      method,
      headers: {
        origin,
        ...(cookie && { cookie }),
        ...(body && { 'content-type': 'application/json' }),
        ...(contexts.has(cookie) && { 'X-GradPath-Edit-Context': contexts.get(cookie)! }),
      },
      ...(body && { body: JSON.stringify(body) }),
    })
    assert.equal(response.status, status, `${method} ${route}`)
    return response
  }
  return Object.assign(request, { origin, contexts })
}

async function signIn(request: Awaited<ReturnType<typeof api>>, index: number) {
  const response = await request('/api/auth/sign-in', 200, 'POST', '', {
    email: demoAccounts[index].email,
    password: passwords[index],
  })
  const cookie = response.headers.get('set-cookie')?.split(';')[0]
  assert(cookie)
  const context = response.headers.get('X-GradPath-Edit-Context')
  assert(context)
  request.contexts.set(cookie, context)
  return cookie
}

function recovery(action: string, database: string, archive: string, expected = 0) {
  const result = spawnSync(process.execPath, [recoveryScript, action, database, archive], {
    cwd: scratch, env, stdio: 'pipe',
  })
  assert.equal(result.status, expected, `${action} ${database} ${archive}`)
}

try {
  const portProbe = createServer().listen(0, '127.0.0.1')
  await once(portProbe, 'listening')
  const address = portProbe.address()
  assert(address && typeof address !== 'string')
  await new Promise<void>((resolve, reject) => {
    portProbe.close((error) => error ? reject(error) : resolve())
  })
  env.LOCAL_POSTGRES_PORT = String(address.port)
  stage = 'initialize the isolated cluster'
  execFileSync(process.execPath, [localScript, 'init'], { cwd: scratch, env, stdio: 'pipe' })
  initialized = true
  const config = parseEnv(await readFile(path.join(scratch, '.env'), 'utf8'))
  assert(config.DATABASE_URL && config.DIRECT_URL && config.TEST_DATABASE_URL)
  execFileSync(prismaCli, ['migrate', 'deploy'], {
    cwd: repo, env: { ...env, DATABASE_URL: config.DATABASE_URL, DIRECT_URL: config.DIRECT_URL },
    stdio: 'pipe',
  })
  source = createPrismaClient(config.DATABASE_URL)
  for (const [index, account] of demoAccounts.entries()) {
    await seedDevelopmentProfile(source, account, await hashPassword(passwords[index]))
  }

  stage = 'save an edit and verify its account and history'
  const sourceRequest = await api(source)
  const first = await signIn(sourceRequest, 0)
  const second = await signIn(sourceRequest, 1)
  const initial = await (await sourceRequest('/api/profile', 200, 'GET', first)).json()
  assert.notEqual(initial.preferredName, recoveredEdit.preferredName)
  const otherProfile = await (await sourceRequest('/api/profile', 200, 'GET', second)).json()
  await sourceRequest('/api/profile', 200, 'PATCH', first, recoveredEdit)
  assert.deepEqual(await (await sourceRequest('/api/profile', 200, 'GET', second)).json(), otherProfile)
  assert.deepEqual(await (await sourceRequest('/api/profile/history', 200, 'GET', second)).json(), { events: [] })
  const savedProfile = await (await sourceRequest('/api/profile', 200, 'GET', first)).json()
  assert.equal(savedProfile.preferredName, recoveredEdit.preferredName)
  assert.deepEqual(savedProfile.academicInterests, recoveredEdit.academicInterests)
  const savedHistory = await (await sourceRequest('/api/profile/history', 200, 'GET', first)).json()
  assert.equal(savedHistory.events.length, 1)
  assert.deepEqual(savedHistory.events[0].changedFields, ['preferredName', 'academicInterests'])
  const sourceEvents = await source.profile_change_events.findMany({
    select: { id: true, actor_user_id: true, profile_user_id: true, changed_at: true, changed_fields: true },
  })
  assert.equal(sourceEvents.length, 1)
  assert.equal(sourceEvents[0].actor_user_id, sourceEvents[0].profile_user_id)

  stage = 'create a private backup and reject invalid recovery requests'
  recovery('backup', 'gradpath_local', 'drill.dump')
  const backupDir = path.join(scratch, '.local-postgres/backups')
  assert.equal((await stat(path.join(backupDir, 'drill.dump'))).mode & 0o777, 0o600)
  await writeFile(path.join(backupDir, 'corrupt.dump'), 'invalid archive', { mode: 0o600 })
  recovery('backup', 'gradpath_local', 'drill.dump', 1)
  recovery('restore', 'gradpath_local', 'drill.dump', 1)
  recovery('restore', 'shared_working_database', 'drill.dump', 1)
  recovery('restore', recoveryName, 'missing.dump', 1)
  recovery('restore', recoveryName, 'corrupt.dump', 1)
  recovery('restore', recoveryName, 'drill.dump')
  recovery('restore', recoveryName, 'drill.dump', 1)

  stage = 'verify restored profiles, relationships, history, and session omission'
  const recoveryUrl = new URL(config.DATABASE_URL)
  recoveryUrl.pathname = '/' + recoveryName
  recovered = createPrismaClient(recoveryUrl.toString())
  assert.equal(await recovered.student_sessions.count(), 0)
  assert.deepEqual(await recovered.profile_change_events.findMany({
    select: { id: true, actor_user_id: true, profile_user_id: true, changed_at: true, changed_fields: true },
  }), sourceEvents)
  const recoveredRequest = await api(recovered)
  await recoveredRequest('/api/profile', 401, 'GET', first)
  const recoveredFirst = await signIn(recoveredRequest, 0)
  const recoveredSecond = await signIn(recoveredRequest, 1)
  assert.deepEqual(await (await recoveredRequest('/api/profile', 200, 'GET', recoveredFirst)).json(), savedProfile)
  assert.deepEqual(await (await recoveredRequest('/api/profile/history', 200, 'GET', recoveredFirst)).json(), savedHistory)
  assert.deepEqual(await (await recoveredRequest('/api/profile', 200, 'GET', recoveredSecond)).json(), otherProfile)
  assert.deepEqual(await (await recoveredRequest('/api/profile/history', 200, 'GET', recoveredSecond)).json(), { events: [] })
  console.log('Recovery drill passed: edited profile, second account, and change history restored through the API. Unsafe targets and old sessions were rejected.')

  stage = 'verify session boundaries and runtime grants on a separate database'
  const verificationUrl = new URL(config.TEST_DATABASE_URL)
  execFileSync(prismaCli, ['migrate', 'deploy'], {
    cwd: repo, env: { ...env, DATABASE_URL: config.DATABASE_URL, DIRECT_URL: verificationUrl.toString() },
    stdio: 'pipe',
  })
  const runtimePassword = randomBytes(24).toString('hex')
  const grants = (await Promise.all(['sprint3-runtime-grants.sql', 'full-app-runtime-grants.sql']
    .map((file) => readFile(path.join(repo, 'scripts', file), 'utf8')))).join('\n')
  execFileSync(env.POSTGRES_BIN ? path.join(env.POSTGRES_BIN, 'psql') : 'psql', [
    '--host=127.0.0.1', `--port=${address.port}`, '--username=gradpath_local', '--dbname=gradpath_local_test',
    '--no-password', '--no-psqlrc', '--set=ON_ERROR_STOP=1',
  ], {
    input: `CREATE ROLE gradpath_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD '${runtimePassword}';\n${grants}`,
    env: { PATH: env.PATH, PGPASSWORD: decodeURIComponent(verificationUrl.password), PGPASSFILE: '/dev/null' },
    stdio: 'pipe',
  })
  const runtimeUrl = new URL(verificationUrl)
  runtimeUrl.username = 'gradpath_runtime'
  runtimeUrl.password = runtimePassword
  const verification = spawnSync(process.execPath, ['--import', 'tsx', runtimeVerification], {
    cwd: repo, env: {
      ...env,
      DATABASE_URL: config.DATABASE_URL,
      TEST_DATABASE_URL: verificationUrl.toString(),
      SPRINT3_TEST_RUNTIME_URL: runtimeUrl.toString(),
    },
    stdio: 'pipe',
  })
  assert.equal(verification.status, 0)
  console.log('Independent run of the Sprint 3 session, history, rollback, and restricted-role suite passed.')

  stage = 'verify full-app endpoints under the restricted runtime role'
  const fullApp = spawnSync(process.execPath, ['--import', 'tsx', path.join(repo, 'scripts/verify-full-app.ts')], {
    cwd: repo, env: {
      ...env, DATABASE_URL: config.DATABASE_URL, TEST_DATABASE_URL: verificationUrl.toString(),
      SPRINT3_TEST_RUNTIME_URL: runtimeUrl.toString(),
    }, stdio: 'inherit',
  })
  assert.equal(fullApp.status, 0)

  if (env.SPRINT3_PLAYWRIGHT_MODULE) {
    stage = 'verify the browser session and profile flows'
    // Keep this process available to serve the real API while Chromium runs.
    const passed = await new Promise((resolve) => {
      execFile(process.execPath, [path.join(repo, 'scripts/verify-sprint3-browser.mjs')], {
        cwd: repo, env: {
          ...env,
          PROFILE_API_TARGET: sourceRequest.origin,
          SPRINT3_BROWSER_PASSWORD_ONE: passwords[0],
          SPRINT3_BROWSER_PASSWORD_TWO: passwords[1],
          SPRINT3_BROWSER_SECOND_NAME: otherProfile.preferredName,
        },
      }, (error, stdout) => {
        process.stdout.write(stdout)
        resolve(!error)
      })
    })
    assert(passed)

    stage = 'verify the connected product features under the restricted database role'
    const productPassword = randomBytes(24).toString('base64url')
    const owner = createPrismaClient(verificationUrl.toString())
    try {
      await seedDevelopmentProfile(owner, demoAccounts[0], await hashPassword(passwords[0]))
      await seedProductDemo(owner, productPassword)
    } finally {
      await owner.$disconnect()
    }
    productRuntime = createPrismaClient(runtimeUrl.toString())
    const productApi = await api(productRuntime)
    const productPassed = await new Promise((resolve) => {
      execFile(process.execPath, [path.join(repo, 'scripts/verify-product-browser.mjs')], {
        cwd: repo, env: {
          ...env, PROFILE_API_TARGET: productApi.origin,
          PRODUCT_BROWSER_STUDENT_PASSWORD: passwords[0],
          PRODUCT_BROWSER_DEMO_PASSWORD: productPassword,
        },
      }, (error, stdout, stderr) => {
        process.stdout.write(stdout)
        process.stderr.write(stderr)
        resolve(!error)
      })
    })
    assert(productPassed)
  }
} catch {
  console.error(`Recovery drill failed while attempting to ${stage}.`)
  process.exitCode = 1
} finally {
  await Promise.all(servers.map((server) => {
    const closed = once(server, 'close')
    server.close()
    return closed
  }))
  await Promise.all([source?.$disconnect(), recovered?.$disconnect(), productRuntime?.$disconnect()])
  if (initialized) {
    const stopped = spawnSync(process.execPath, [localScript, 'stop'], { cwd: scratch, env, stdio: 'pipe' })
    if (stopped.status !== 0) throw Error('Could not stop the disposable PostgreSQL cluster for cleanup.')
  }
  await rm(scratch, { recursive: true, force: true })
}

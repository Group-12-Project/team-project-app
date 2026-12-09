import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { createServer } from 'vite'

const {
  SPRINT3_PLAYWRIGHT_MODULE,
  SPRINT3_BROWSER_PASSWORD_ONE,
  SPRINT3_BROWSER_PASSWORD_TWO,
  SPRINT3_BROWSER_SECOND_NAME,
  PROFILE_API_TARGET,
} = process.env

assert(SPRINT3_PLAYWRIGHT_MODULE && SPRINT3_BROWSER_PASSWORD_ONE &&
  SPRINT3_BROWSER_PASSWORD_TWO && SPRINT3_BROWSER_SECOND_NAME && PROFILE_API_TARGET)
const { chromium } = await import(pathToFileURL(SPRINT3_PLAYWRIGHT_MODULE).href)
const vite = await createServer({ server: { host: '127.0.0.1', port: 0 } })
let browser
let stage = 'start the browser'
const responses = []

try {
  await vite.listen()
  const address = vite.httpServer.address()
  assert(address && typeof address !== 'string')
  browser = await chromium.launch()
  // Use an explicit context so the regression can open multiple tabs sharing cookies.
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('response', (response) => {
    const { pathname } = new URL(response.url())
    if (pathname.startsWith('/api/')) responses.push(`${response.request().method()} ${pathname} ${response.status()}`)
  })
  await page.goto(`http://127.0.0.1:${address.port}/#/profile`)
  const email = page.getByLabel('University email')
  const password = page.getByLabel('Password', { exact: true })
  const heading = (name) => page.getByRole('heading', { name, exact: true })
  const history = page.getByRole('region', { name: 'Profile change history' })
  const signOut = () => page.getByRole('button', { name: 'Sign out', exact: true })
  const noHorizontalOverflow = async () =>
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const signIn = async (address, secret) => {
    await email.fill(address)
    await page.keyboard.press('Tab')
    assert(await password.evaluate((field) => field === document.activeElement))
    await password.fill(secret)
    await page.keyboard.press('Enter')
  }

  stage = 'check the signed-out mobile sign-in form'
  await heading('Sign in to GradPath').waitFor()
  assert(await email.evaluate((field) => field === document.activeElement))
  assert.equal(await heading('Recovery drill edit').count(), 0)
  await noHorizontalOverflow()
  stage = 'reject invalid credentials from the mobile form'
  await signIn('demo.student@example.invalid', 'incorrect-fictional-password')
  await page.getByText('The email or password is incorrect.').waitFor()
  assert(await password.evaluate((field) => field === document.activeElement))

  stage = 'sign in and save through the mobile UI'
  await signIn('demo.student@example.invalid', SPRINT3_BROWSER_PASSWORD_ONE)
  await heading('Recovery drill edit').waitFor()
  await history.getByText(/Preferred name/).waitFor()
  await noHorizontalOverflow()
  await page.getByRole('button', { name: 'Edit profile' }).click()
  await page.getByLabel('Preferred name').fill('Keyboard browser check')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await heading('Keyboard browser check').waitFor()
  await history.getByText('Preferred name', { exact: true }).waitFor()
  await noHorizontalOverflow()

  stage = 'lose the session while editing and switch accounts'
  await page.getByRole('button', { name: 'Edit profile' }).click()
  await page.getByLabel('Preferred name').fill('Discard this browser draft')
  await page.context().clearCookies()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.getByText(/your session ended/i).waitFor()
  assert.equal(await page.getByLabel('Preferred name').count(), 0)
  await signIn('second.student@example.invalid', SPRINT3_BROWSER_PASSWORD_TWO)
  await heading(SPRINT3_BROWSER_SECOND_NAME).waitFor()
  await history.getByText('No profile changes recorded yet.').waitFor()
  assert.equal(await page.getByText('Keyboard browser check').count(), 0)

  stage = 'check desktop reload, keyboard sign-out, and browser storage'
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.reload()
  await heading(SPRINT3_BROWSER_SECOND_NAME).waitFor()
  await noHorizontalOverflow()
  await signOut().focus()
  await page.keyboard.press('Enter')
  await heading('Sign in to GradPath').waitFor()
  assert(await email.evaluate((field) => field === document.activeElement))
  assert.equal(await heading(SPRINT3_BROWSER_SECOND_NAME).count(), 0)
  assert.equal(await history.count(), 0)
  assert(await page.evaluate(() => localStorage.length === 0 && sessionStorage.length === 0))
  assert.equal((await page.context().cookies()).some((cookie) => cookie.name === 'gradpath_session'), false)
  stage = 'reject an A draft after another tab switches the shared cookie to B'
  await signIn('demo.student@example.invalid', SPRINT3_BROWSER_PASSWORD_ONE)
  await heading('Keyboard browser check').waitFor()
  const snapshot = async (tab) => ({
    profile: await (await tab.context().request.get(`http://127.0.0.1:${address.port}/api/profile`)).json(),
    history: await (await tab.context().request.get(`http://127.0.0.1:${address.port}/api/profile/history`)).json(),
  })
  const firstBefore = await snapshot(page)
  stage = 'open the stale A editor'
  await page.getByRole('button', { name: 'Edit profile' }).click()
  await page.getByLabel('Preferred name').fill('A draft must not overwrite B')
  const otherTab = await page.context().newPage()
  stage = 'open a second tab in the shared browser session'
  await otherTab.goto(`http://127.0.0.1:${address.port}/#/profile`)
  await otherTab.getByRole('heading', { name: 'Keyboard browser check', exact: true }).waitFor()
  stage = 'switch the second tab from A to B'
  await otherTab.getByRole('button', { name: 'Sign out', exact: true }).click()
  await otherTab.getByLabel('University email').fill('second.student@example.invalid')
  await otherTab.getByLabel('Password', { exact: true }).fill(SPRINT3_BROWSER_PASSWORD_TWO)
  await otherTab.getByRole('button', { name: 'Sign in', exact: true }).click()
  await otherTab.getByRole('heading', { name: SPRINT3_BROWSER_SECOND_NAME, exact: true }).waitFor()
  const secondBefore = await snapshot(otherTab)
  stage = 'reject the stale A save under the B cookie'
  const staleReply = page.waitForResponse((response) =>
    response.url().endsWith('/api/profile') && response.request().method() === 'PATCH')
  await page.getByRole('button', { name: 'Save changes' }).click()
  const rejected = await staleReply
  assert.equal(rejected.status(), 409)
  assert.equal((await rejected.json()).error.code, 'SESSION_CHANGED')
  await page.getByText(/your session changed in another tab/i).waitFor()
  assert.equal(await page.getByLabel('Preferred name').count(), 0)
  stage = 'confirm B profile and history are unchanged'
  assert.deepEqual(await snapshot(otherTab), secondBefore)
  assert.equal(secondBefore.profile.preferredName, SPRINT3_BROWSER_SECOND_NAME)
  assert.deepEqual(secondBefore.history, { events: [] })
  stage = 'confirm A profile and history are unchanged'
  await signIn('demo.student@example.invalid', SPRINT3_BROWSER_PASSWORD_ONE)
  await heading('Keyboard browser check').waitFor()
  assert.deepEqual(await snapshot(page), firstBefore)
  await otherTab.close()
  console.log('Chromium Sprint 3 checks passed: keyboard, responsive layouts, save-to-history, session loss, account switching, and cross-tab stale-save rejection with both profiles and histories unchanged.')
} catch (error) {
  console.log(`Chromium check failed while attempting to ${stage}.`)
  console.log('Failure type:', error.name)
  if (error instanceof TypeError) console.log(error.message)
  if (error instanceof assert.AssertionError) console.log('Failed assertion operator:', error.operator)
  console.log('Browser API responses:', responses.join(', ') || 'none')
  process.exitCode = 1
} finally {
  await browser?.close()
  await vite.close()
}

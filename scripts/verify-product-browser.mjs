import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { createServer } from 'vite'

const { SPRINT3_PLAYWRIGHT_MODULE, PROFILE_API_TARGET, PRODUCT_BROWSER_STUDENT_PASSWORD, PRODUCT_BROWSER_DEMO_PASSWORD } = process.env
assert(SPRINT3_PLAYWRIGHT_MODULE && PROFILE_API_TARGET && PRODUCT_BROWSER_STUDENT_PASSWORD && PRODUCT_BROWSER_DEMO_PASSWORD)
const { chromium } = await import(pathToFileURL(SPRINT3_PLAYWRIGHT_MODULE).href)
const vite = await createServer({ server: { host: '127.0.0.1', port: 0 } })
let browser
let stage = 'start Chromium'
try {
  await vite.listen()
  const address = vite.httpServer.address()
  assert(address && typeof address !== 'string')
  const origin = `http://127.0.0.1:${address.port}`
  browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  page.setDefaultTimeout(10000)
  await page.goto(origin + '/#/')

  const link = (name) => page.getByRole('navigation').getByRole('link', { name, exact: true }).click()
  const heading = (name) => page.getByRole('heading', { name, exact: true }).waitFor()
  const text = (value) => page.getByText(value, { exact: true }).waitFor()
  const profileStatus = (status) => page.getByRole('region', { name: 'Academic information' })
    .getByText(status, { exact: true }).waitFor()
  const button = (name) => page.getByRole('button', { name, exact: true })
  const go = (route) => page.goto(origin + '/#/' + route)
  const signIn = async (email, password = PRODUCT_BROWSER_DEMO_PASSWORD) => {
    await heading('Sign in to GradPath')
    await page.getByLabel('University email').fill(email)
    await page.keyboard.press('Tab')
    assert(await page.getByLabel('Password', { exact: true }).evaluate((input) => input === document.activeElement))
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.keyboard.press('Enter')
    await button('Sign out').waitFor()
    await page.getByRole('navigation', { name: 'Primary navigation' }).waitFor()
  }
  const signOut = async () => { await button('Sign out').click(); await heading('Sign in to GradPath') }
  const noOverflow = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const checkStatus = async (route, expected, method = 'GET', body) => {
    const actual = await page.evaluate(async ({ route, method, body }) => {
      const session = await fetch('/api/auth/session')
      const context = session.headers.get('X-GradPath-Edit-Context')
      const response = await fetch('/api/product/' + route, {
        method, headers: { 'X-GradPath-Edit-Context': context, ...(body && { 'Content-Type': 'application/json' }) },
        ...(body && { body: JSON.stringify(body) }),
      })
      return response.status
    }, { route, method, body })
    assert.equal(actual, expected)
  }

  stage = 'student course discovery and mobile comparison'
  await signIn('demo.student@example.invalid', PRODUCT_BROWSER_STUDENT_PASSWORD)
  await link('Classes')
  await heading('Classes')
  await page.getByLabel('Search courses').fill('security')
  await button('Search').click()
  await page.getByRole('checkbox', { name: 'Compare GP 6101' }).check()
  await page.getByRole('checkbox', { name: 'Compare GP 6401' }).check()
  await heading('Course comparison')
  await page.getByRole('columnheader', { name: 'GP 6101' }).waitFor()
  await page.getByRole('columnheader', { name: 'GP 6401' }).waitFor()
  await noOverflow()

  stage = 'student preferences, plan totals, duplicates, and sign-in persistence'
  await link('Preferences')
  await page.getByLabel('Preferred start').fill('08:00')
  await page.getByLabel('Preferred end').fill('12:30')
  await button('Save preferences').click()
  await text('Preferred class hours saved.')
  await link('Schedule')
  await page.getByText('Fits preferred hours', { exact: true }).first().waitFor()
  await button('Add GP 6201 section 01').click()
  await text('1 course · 3 planned credits')
  assert(await page.getByRole('button', { name: 'Add GP 6201 section 02', exact: true }).isDisabled())
  await page.getByText('Outside preferred hours', { exact: true }).first().waitFor()
  const courseLink = page.getByRole('link', { name: 'GP 6201 · Applied Cyber Defense', exact: true }).first()
  const assignedCode = (await courseLink.getAttribute('href')).split('/').at(-1)
  await checkStatus('advising', 403)
  await signOut()
  await signIn('demo.student@example.invalid', PRODUCT_BROWSER_STUDENT_PASSWORD)
  await link('Schedule')
  await text('1 course · 3 planned credits')
  await button('Remove GP 6201 section 01').click()
  await text('0 courses · 0 planned credits')
  await link('Preferences')
  assert.equal(await page.getByLabel('Preferred start').inputValue(), '08:00')
  assert.equal(await page.getByLabel('Preferred end').inputValue(), '12:30')

  stage = 'goal creation, editing, removal, recommendation reasons, and skill links'
  await link('Goals and recommendations')
  await page.getByLabel('Goal description').fill('Study research methods')
  await button('Add goal').click()
  await text('Matches your academic goal: Study research methods')
  await page.getByRole('listitem').filter({ hasText: 'Study research methods' })
    .getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByLabel('Goal description').fill('Practice technical communication')
  await button('Update goal').click()
  await page.getByText('Matches your academic goal: Practice technical communication', { exact: true }).first().waitFor()
  await page.getByRole('listitem').filter({ hasText: 'Practice technical communication' })
    .getByRole('button', { name: 'Remove', exact: true }).click()
  await text('Goal removed.')
  await link('Career Readiness')
  await page.getByLabel('Skill category').selectOption('Security')
  const skill = page.locator('summary').filter({ hasText: 'Threat modeling' })
  await skill.focus()
  await page.keyboard.press('Enter')
  const resource = page.getByRole('link', { name: /Open Threat modeling resource/ })
  const resourceUrl = await resource.getAttribute('href')
  assert.equal(new URL(resourceUrl).hostname, 'owasp.org')
  // Verify the external navigation without requiring Internet access for local validation.
  await page.context().route('https://owasp.org/**', (route) => route.fulfill({ status: 200, body: 'Resource navigation verified' }))
  const opened = page.waitForEvent('popup')
  await resource.click()
  const popup = await opened
  await popup.waitForLoadState()
  assert.equal(new URL(popup.url()).hostname, 'owasp.org')
  await popup.close()

  stage = 'review moderation and refreshed catalog aggregates'
  await link('Course ratings')
  const reviewRoute = await page.getByRole('link', { name: 'GP 6101 · Secure Software Foundations' }).getAttribute('href')
  await page.getByRole('link', { name: 'GP 6101 · Secure Software Foundations' }).click()
  for (const label of ['Overall rating', 'Workload', 'Technical difficulty', 'Reading', 'Testing', 'Group work']) {
    await page.getByLabel(label, { exact: true }).selectOption('5')
  }
  await page.getByLabel('Written feedback').fill('The design exercises made it easier to explain tradeoffs.')
  await button('Submit review').click()
  await text('Review submitted for moderation.')
  await text('4.0 / 5 · 1 published')
  await button('Update review').waitFor()
  await page.getByLabel('Written feedback').fill('The design exercises made it easier to document tradeoffs.')
  await button('Update review').click()
  await text('Review submitted for moderation.')
  await text('4.0 / 5 · 1 published')
  await checkStatus(`reviews/${assignedCode}`, 403, 'PUT', {
    rating: 5, workload: 5, difficulty: 5, reading: 5, testing: 5, group_work: 5, text: 'Ineligible review',
  })
  await signOut()
  await signIn('moderator@gradpath.example.invalid')
  await link('Moderation')
  await button('Publish review').click()
  await text('Review published.')
  await signOut()

  stage = 'advisor creates and updates a student with attribution'
  await signIn('advisor@gradpath.example.invalid')
  await link('Advising')
  await page.getByLabel('Search assigned students').fill('demo.student@example.invalid')
  await button('Search').click()
  await page.getByText(/demo\.student@example\.invalid · Record/).waitFor()
  await page.getByLabel('Full name').fill('Jordan Sample')
  await page.getByLabel('Student email').fill('jordan-sample@gradpath.example.invalid')
  const createdRecord = page.waitForResponse((response) =>
    response.url().endsWith('/api/product/advising') && response.request().method() === 'POST')
  await button('Create and assign').click()
  const createdResponse = await createdRecord
  assert.equal(createdResponse.status(), 200, 'The restricted runtime role must be able to create an assigned record')
  await heading('Jordan Sample')
  const newRoute = new URL(page.url()).hash.slice(2)
  await page.getByLabel('Preferred name').fill('Jordy Sample')
  await page.getByLabel('Career goal').fill('Prepare for applied security work')
  await button('Save advising changes').click()
  await text('Advising changes saved.')
  await page.getByText(/Ana Martinez .*Preferred name.*Career goal/).waitFor()
  await link('Advising')
  await page.getByRole('link', { name: 'Jordan Sample', exact: true }).click()
  assert.equal(await page.getByLabel('Preferred name').inputValue(), 'Jordy Sample')
  await signOut()

  stage = 'other-account access denied, published reviews visible, and role profiles'
  await signIn('other-advisor@gradpath.example.invalid')
  await checkStatus(newRoute, 404)
  await checkStatus('advising/900001', 404)
  await checkStatus(newRoute, 404, 'PATCH', { careerGoal: 'Outside assignment' })
  await signOut()
  await signIn('prospective@gradpath.example.invalid')
  await link('My Profile')
  await profileStatus('Prospective student')
  await checkStatus(newRoute, 403)
  await go(reviewRoute.slice(2))
  await text('4.5 / 5 · 2 published')
  await page.getByText(/Alumni contributor/).waitFor()
  await text('The design exercises made it easier to document tradeoffs.')
  await link('Classes')
  await page.getByRole('checkbox', { name: 'Compare GP 6101' }).check()
  await page.getByRole('checkbox', { name: 'Compare GP 6401' }).check()
  await page.getByRole('table').getByRole('cell', { name: '4.5 / 5 · 2 published', exact: true }).waitFor()
  await signOut()
  await signIn('returning@gradpath.example.invalid')
  await link('My Profile')
  await profileStatus('Returning student')
  await noOverflow()
  await signOut()
  await signIn('alumni@gradpath.example.invalid')
  await link('My Profile')
  await profileStatus('Alumni')
  console.log('GradPath product browser checks passed: roles, advising, isolation, reviews, course comparison, persistent plans/preferences, goals, recommendations, and the skills resource.')
} catch (error) {
  console.error(`Product browser verification stopped at ${stage} (${error.name}).`)
  console.error(error.message.split('\n').slice(0, 7).join('\n').replaceAll(PRODUCT_BROWSER_DEMO_PASSWORD, '[fixture]').replaceAll(PRODUCT_BROWSER_STUDENT_PASSWORD, '[fixture]'))
  process.exitCode = 1
} finally {
  await browser?.close()
  await vite.close()
}

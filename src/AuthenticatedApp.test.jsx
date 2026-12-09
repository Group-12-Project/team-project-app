import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import AuthenticatedApp from './AuthenticatedApp.jsx'
import { sampleProfile } from './data/sampleProfile.js'

const firstEmail = 'demo.student@example.invalid'
const secondEmail = 'second.student@example.invalid'
const firstProfile = { ...sampleProfile, preferredName: 'First Student' }
const secondProfile = { ...sampleProfile, id: 'second-profile', preferredName: 'Second Student' }
const event = { id: '1', changedAt: '2026-12-06T17:00:00.000Z', changedFields: ['preferredName'] }

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status })
}

function simulateApi({ signedIn = false, profileResponse, historyResponse, signOutResponse } = {}) {
  let account = signedIn ? firstEmail : null
  let serial = 1
  let editContext = String(serial).padStart(43, 'x')
  const switchAccount = (email) => { account = email; editContext = String(++serial).padStart(43, 'x') }
  const session = () => new Response(JSON.stringify({ authenticated: Boolean(account) }), {
    headers: account ? { 'X-GradPath-Edit-Context': editContext } : {},
  })
  const profiles = { [firstEmail]: firstProfile, [secondEmail]: secondProfile }
  const histories = { [firstEmail]: [], [secondEmail]: [] }
  const fetch = vi.fn(async (path, options) => {
    if (path === '/api/auth/session') return session()
    if (path === '/api/auth/sign-in') {
      const { email, password } = JSON.parse(options.body)
      if (profiles[email] && password === 'fixture-password') {
        switchAccount(email)
        return session()
      }
      return json({ error: { code: 'INVALID_CREDENTIALS' } }, 401)
    }
    if (path === '/api/auth/sign-out') {
      if (account && options?.headers?.['X-GradPath-Edit-Context'] !== editContext) {
        return json({ error: { code: 'SESSION_CHANGED' } }, 409)
      }
      const response = signOutResponse?.()
      if (response) return response
      account = null
      return new Response(null, { status: 204 })
    }
    if (!account) return new Response(null, { status: 401 })
    const supplied = options?.headers?.['X-GradPath-Edit-Context']
    if ((options?.method === 'PATCH' || supplied) && supplied !== editContext) {
      return json({ error: { code: 'SESSION_CHANGED' } }, 409)
    }
    if (path === '/api/profile/history') return historyResponse?.(account) ?? json({ events: histories[account] })
    if (path !== '/api/profile') throw Error('Unexpected API route')
    const response = profileResponse?.(options, account)
    if (response) return response
    if (options.method === 'PATCH') {
      profiles[account] = { ...profiles[account], ...JSON.parse(options.body) }
      histories[account] = [event]
    }
    return json(profiles[account])
  })
  vi.stubGlobal('fetch', fetch)
  fetch.switchAccount = switchAccount
  return fetch
}

async function signIn(user, email = firstEmail, password = 'fixture-password') {
  const username = await screen.findByLabelText('University email')
  await user.clear(username)
  await user.type(username, email)
  await user.type(screen.getByLabelText('Password'), password)
  await user.keyboard('{Enter}')
}

beforeEach(() => { window.location.hash = '#/profile' })
afterEach(() => vi.unstubAllGlobals())

it('checks the session, gates protected pages, handles failed sign-in, and accepts keyboard sign-in', async () => {
  const fetch = simulateApi()
  const user = userEvent.setup()
  render(<AuthenticatedApp />)
  await waitFor(() => expect(screen.getByLabelText('University email')).toHaveFocus())
  expect(fetch.mock.calls.map(([path]) => path)).toEqual(['/api/auth/session'])
  await signIn(user, firstEmail, 'wrong-password')
  expect(await screen.findByRole('alert')).toHaveTextContent('incorrect')
  await waitFor(() => expect(screen.getByLabelText('Password')).toHaveFocus())
  expect(screen.getByLabelText('Password')).toHaveValue('')
  await signIn(user)
  expect(await screen.findByRole('heading', { name: 'First Student' })).toBeVisible()
  await waitFor(() => expect(screen.getByRole('main')).toHaveFocus())
  expect(await screen.findByText('No profile changes recorded yet.')).toBeVisible()
})

it('refreshes read-only history after a confirmed save', async () => {
  const fetch = simulateApi({ signedIn: true })
  const user = userEvent.setup()
  render(<AuthenticatedApp />)
  expect(await screen.findByText('No profile changes recorded yet.')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Edit profile' }))
  const field = await screen.findByLabelText(/preferred name/i)
  await user.clear(field)
  await user.type(field, 'Updated Student')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByRole('heading', { name: 'Updated Student' })).toBeVisible()
  const history = screen.getByRole('region', { name: 'Profile change history' })
  expect(await within(history).findByText('Preferred name')).toBeVisible()
  expect(history.querySelector('time')).toHaveAttribute('datetime', event.changedAt)
  expect(within(history).queryByRole('button')).not.toBeInTheDocument()
  expect(fetch.mock.calls.filter(([path]) => path === '/api/profile/history')).toHaveLength(2)
})

it('clears the draft on a protected 401 and opens the second account without prior data', async () => {
  simulateApi({
    signedIn: true,
    profileResponse: (options, account) => options.method === 'PATCH' && account === firstEmail
      ? new Response(null, { status: 401 }) : null,
    historyResponse: (account) => json({ events: account === firstEmail ? [event] : [] }),
  })
  const user = userEvent.setup()
  window.location.hash = '#/profile/edit'
  render(<AuthenticatedApp />)
  const field = await screen.findByLabelText(/preferred name/i)
  await user.clear(field)
  await user.type(field, 'Private draft')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByText(/your session ended/i)).toBeVisible()
  expect(screen.queryByDisplayValue('Private draft')).not.toBeInTheDocument()
  await signIn(user, secondEmail)
  expect(await screen.findByRole('heading', { name: 'Second Student' })).toBeVisible()
  expect(await screen.findByText('No profile changes recorded yet.')).toBeVisible()
  expect(screen.queryByText('First Student')).not.toBeInTheDocument()
})

it('hides personal data immediately when signing out and handles an unconfirmed response', async () => {
  const replies = [json({}, 503)]
  const fetch = simulateApi({ signedIn: true, signOutResponse: () => replies.shift() })
  const user = userEvent.setup()
  render(<AuthenticatedApp />)
  expect(await screen.findByRole('heading', { name: 'First Student' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Sign out' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('could not confirm sign-out')
  expect(screen.queryByText('First Student')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Retry sign-out' }))
  expect(await screen.findByLabelText('University email')).toHaveFocus()
  expect(fetch.mock.calls.filter(([path]) => path === '/api/auth/sign-out')).toHaveLength(2)
})

it('retries an unavailable history without hiding the profile', async () => {
  const replies = [json({}, 503), json({ events: [event] })]
  simulateApi({ signedIn: true, historyResponse: () => replies.shift() })
  const user = userEvent.setup()
  render(<AuthenticatedApp />)
  expect(await screen.findByRole('alert')).toHaveTextContent('could not load your profile history')
  expect(screen.getByRole('heading', { name: 'First Student' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Retry history' }))
  const history = screen.getByRole('region', { name: 'Profile change history' })
  expect(await within(history).findByText('Preferred name')).toBeVisible()
})

it('ignores a late save response from an account that signed out', async () => {
  let finishSave
  const fetch = simulateApi({
    signedIn: true,
    profileResponse: (options) => options.method === 'PATCH'
      ? new Promise((resolve) => { finishSave = resolve }) : null,
  })
  const user = userEvent.setup()
  window.location.hash = '#/profile/edit'
  render(<AuthenticatedApp />)
  const field = await screen.findByLabelText(/preferred name/i)
  await user.clear(field)
  await user.type(field, 'Private draft')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Sign out' }))
  await signIn(user, secondEmail)
  await user.click(await screen.findByRole('button', { name: 'Edit profile' }))
  expect(await screen.findByDisplayValue('Second Student')).toBeVisible()
  const save = fetch.mock.calls.find(([, options]) => options?.method === 'PATCH')
  expect(save[1].signal.aborted).toBe(true)
  await act(async () => { finishSave(json({ ...firstProfile, preferredName: 'Private draft' })) })
  expect(window.location.hash).toBe('#/profile/edit')
  expect(await screen.findByDisplayValue('Second Student')).toBeVisible()
  expect(screen.queryByDisplayValue('Private draft')).not.toBeInTheDocument()
})

it('discards an old editor after another tab changes accounts without changing the new profile or history', async () => {
  const fetch = simulateApi({ signedIn: true })
  const user = userEvent.setup()
  window.location.hash = '#/profile/edit'
  render(<AuthenticatedApp />)
  const field = await screen.findByLabelText(/preferred name/i)
  await user.clear(field)
  await user.type(field, 'First account private draft')
  fetch.switchAccount(secondEmail)
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByText(/your session changed in another tab/i)).toBeVisible()
  expect(screen.queryByDisplayValue('First account private draft')).not.toBeInTheDocument()
  await signIn(user, secondEmail)
  expect(await screen.findByRole('heading', { name: 'Second Student' })).toBeVisible()
  expect(await screen.findByText('No profile changes recorded yet.')).toBeVisible()
  const save = fetch.mock.calls.find(([, options]) => options?.method === 'PATCH')
  expect(save[1].headers['X-GradPath-Edit-Context']).toBe('1'.padStart(43, 'x'))
})

it('returns a stale tab to sign-in while preserving the active session', async () => {
  const fetch = simulateApi({ signedIn: true })
  const user = userEvent.setup()
  render(<AuthenticatedApp />)
  expect(await screen.findByRole('heading', { name: 'First Student' })).toBeVisible()
  fetch.switchAccount(secondEmail)
  await user.click(screen.getByRole('button', { name: 'Sign out' }))
  expect(await screen.findByText(/session changed in another tab/i)).toBeVisible()
  const session = await fetch('/api/auth/session')
  expect(await session.json()).toEqual({ authenticated: true })
})

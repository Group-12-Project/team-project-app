// @vitest-environment node
import type { IncomingMessage, ServerResponse } from 'node:http'
import { expect, it, vi } from 'vitest'
import type { PrismaClient } from '../generated/prisma/client.ts'
import { demoAccounts } from './accounts.ts'
import { createSessions, sessionContextHeader } from './session.ts'

const firstToken = 'a'.repeat(43)
const secondToken = 'b'.repeat(43)
function request(token: string, context?: string) {
  return { headers: {
    cookie: `gradpath_session=${token}`,
    ...(context !== undefined && { [sessionContextHeader.toLowerCase()]: context }),
  }, method: 'GET' } as unknown as IncomingMessage
}

async function fixture() {
  const db = { student_sessions: { findFirst: vi.fn().mockResolvedValue({ user_id: demoAccounts[0].userId, users: { role: 'student', student_profiles: null } }) } }
  const sessions = createSessions(db as unknown as PrismaClient, false)
  async function context(token: string) {
    const headers = new Map<string, string>()
    const response = {
      setHeader: (key: string, value: string) => headers.set(key, value),
      writeHead() { return this },
      end: vi.fn(),
    } as unknown as ServerResponse
    await sessions.handle('/api/auth/session', request(token), response)
    return headers.get(sessionContextHeader)!
  }
  return { sessions, context, db }
}

it('binds an editor to its session rather than just its account', async () => {
  const { sessions, context } = await fixture()
  const first = await context(firstToken)
  const second = await context(secondToken)
  expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/)
  expect(first).not.toBe(firstToken)
  expect(second).not.toBe(first)
  expect(() => sessions.requireContext(request(firstToken, first))).not.toThrow()
  // The fixture resolves both tokens to the same account; session rotation must still reject the draft.
  expect(() => sessions.requireContext(request(secondToken, first))).toThrow(expect.objectContaining({
    status: 409, code: 'SESSION_CHANGED',
  }))
})

it.each([undefined, '', 'invalid', firstToken])('rejects missing or unbound editor context %s', async (supplied) => {
  const { sessions } = await fixture()
  expect(() => sessions.requireContext(request(firstToken, supplied))).toThrow(expect.objectContaining({
    status: 409, code: 'SESSION_CHANGED',
  }))
})

it('does not expose a context for a signed-out response', async () => {
  const { sessions, db } = await fixture()
  db.student_sessions.findFirst.mockResolvedValue(null as never)
  const setHeader = vi.fn()
  const response = { setHeader, writeHead() { return this }, end: vi.fn() } as unknown as ServerResponse
  await sessions.handle('/api/auth/session', request(firstToken), response)
  expect(setHeader).not.toHaveBeenCalled()
})

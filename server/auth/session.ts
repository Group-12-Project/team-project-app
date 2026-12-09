import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { PrismaClient } from '../generated/prisma/client.ts'
import { readJson } from '../json.ts'
import { ProfileError } from '../profile/errors.ts'
import { studentPublicId } from './accounts.ts'
import { verifyPassword } from './password.ts'

const lifetimeSeconds = 8 * 60 * 60
const cookieName = 'gradpath_session'
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex')
export const sessionContextHeader = 'X-GradPath-Edit-Context'
const editContext = (token: string) => createHash('sha256')
  .update('gradpath:profile-edit-context:').update(token).digest('base64url')

export function requireSameOrigin(request: IncomingMessage) {
  const origin = request.headers.origin
  const fetchSite = request.headers['sec-fetch-site']
  if ((fetchSite && fetchSite !== 'same-origin') ||
      (origin && origin !== `https://${request.headers.host}` && origin !== `http://${request.headers.host}`)) {
    throw new ProfileError(403, 'ORIGIN_FORBIDDEN', 'Use the same origin to submit this request.')
  }
}

const supportedRoles = ['student', 'advisor', 'admin'] as const

export interface AccountIdentity {
  userId: bigint
  publicId: string
  role: 'student' | 'advisor' | 'admin'
  studentStatus: string | null
}

export function createSessions(db: PrismaClient, secure: boolean) {
  function readToken(request: IncomingMessage) {
    const entry = request.headers.cookie?.split(';').map((value) => value.trim())
      .find((value) => value.startsWith(`${cookieName}=`))
    const token = entry?.slice(cookieName.length + 1)
    return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined
  }

  function setCookie(response: ServerResponse, token: string, maxAge: number) {
    const flags = secure ? '; Secure' : ''
    response.setHeader('Set-Cookie', `${cookieName}=${token}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${flags}`)
  }

  function requireContext(request: IncomingMessage) {
    const token = readToken(request)
    const supplied = request.headers[sessionContextHeader.toLowerCase()]
    if (!token || typeof supplied !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(supplied) ||
        !timingSafeEqual(Buffer.from(supplied), Buffer.from(editContext(token)))) {
      throw new ProfileError(409, 'SESSION_CHANGED', 'Your session changed. Sign in again before editing.')
    }
  }

  async function identity(request: IncomingMessage): Promise<AccountIdentity | undefined> {
    const token = readToken(request)
    if (!token) return undefined
    const session = await db.student_sessions.findFirst({
      where: {
        token_hash: tokenHash(token),
        expires_at: { gt: new Date() },
        users: { role: { in: [...supportedRoles] }, account_status: 'active', password_hash: { not: null } },
      },
      select: { user_id: true, users: { select: {
        role: true, student_profiles: { select: { student_status: true } },
      } } },
    })
    if (!session) return undefined
    return {
      userId: session.user_id,
      publicId: studentPublicId(session.user_id),
      role: session.users.role,
      studentStatus: session.users.student_profiles?.student_status ?? null,
    }
  }

  async function handle(path: string, request: IncomingMessage, response: ServerResponse) {
    const method = path === '/api/auth/session' ? 'GET' : 'POST'
    if (request.method !== method) {
      response.setHeader('Allow', method)
      throw new ProfileError(405, 'INVALID_REQUEST', `Use ${method} for this resource.`)
    }
    if (method === 'GET') {
      const account = await identity(request)
      if (account) {
        response.setHeader(sessionContextHeader, editContext(readToken(request)!))
        response.setHeader('X-GradPath-Role', account.role)
      }
      response.writeHead(200).end(JSON.stringify({ authenticated: Boolean(account) }))
      return
    }
    requireSameOrigin(request)
    const previous = readToken(request)
    if (path === '/api/auth/sign-out') {
      if (previous) {
        requireContext(request)
        await db.student_sessions.deleteMany({ where: { token_hash: tokenHash(previous) } })
      }
      setCookie(response, '', 0)
      response.writeHead(204).end()
      return
    }

    const body = await readJson(request)
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        !('email' in body) || typeof body.email !== 'string' || body.email.length > 255 ||
        !('password' in body) || typeof body.password !== 'string' || body.password.length > 256 ||
        Object.keys(body).length !== 2) {
      throw new ProfileError(400, 'INVALID_REQUEST', 'Send email and password.')
    }
    const email = body.email.trim().toLowerCase()
    const user = await db.users.findUnique({
      where: { university_email: email, role: { in: [...supportedRoles] }, account_status: 'active' },
      select: { id: true, role: true, password_hash: true },
    })
    if (!await verifyPassword(body.password, user?.password_hash ?? null) || !user) {
      throw new ProfileError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.')
    }

    const token = randomBytes(32).toString('base64url')
    const now = new Date()
    await db.$transaction(async (tx) => {
      await tx.student_sessions.deleteMany({
        where: { OR: [
          { user_id: user.id, expires_at: { lte: now } },
          ...(previous ? [{ token_hash: tokenHash(previous) }] : []),
        ] },
      })
      await tx.student_sessions.create({
        data: {
          token_hash: tokenHash(token), user_id: user.id,
          expires_at: new Date(now.getTime() + lifetimeSeconds * 1000),
        },
      })
    })
    setCookie(response, token, lifetimeSeconds)
    response.setHeader(sessionContextHeader, editContext(token))
    response.setHeader('X-GradPath-Role', user.role)
    response.writeHead(200).end(JSON.stringify({ authenticated: true }))
  }

  return { identity, handle, requireContext }
}

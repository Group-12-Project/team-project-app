import { isProfile } from './profileService.js'

export class ProfileApiError extends Error {
  constructor(message, code, fields, status) {
    super(message)
    this.code = code
    this.fields = fields
    this.status = status
  }
}

const contextHeader = 'X-GradPath-Edit-Context'

async function request(path, options, readResponse) {
  let response
  try {
    response = await fetch(path, options)
  } catch {
    throw new ProfileApiError('The request could not be confirmed. Please try again.', 'UNCONFIRMED')
  }
  if (response.status === 204) return undefined
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ProfileApiError(body?.error?.message || 'The request failed.', body?.error?.code, body?.error?.fields, response.status)
  }
  return readResponse ? readResponse(body, response) : body
}

function withContext(options, editContext) {
  return editContext ? { ...options, headers: { ...options.headers, [contextHeader]: editContext } } : options
}

function readSession(body, response) {
  if (typeof body?.authenticated !== 'boolean') throw new ProfileApiError('The session could not be confirmed.', 'UNCONFIRMED')
  const editContext = response.headers.get(contextHeader)
  if (body.authenticated && !/^[A-Za-z0-9_-]{43}$/.test(editContext ?? '')) {
    throw new ProfileApiError('The session could not be confirmed.', 'UNCONFIRMED')
  }
  const role = response.headers.get('X-GradPath-Role')
  return { authenticated: body.authenticated, editContext, ...(role && { role }) }
}

function jsonOptions(method, data, signal) {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal,
  }
}

async function profileRequest(options) {
  const body = await request('/api/profile', options)
  if (!isProfile(body)) throw new ProfileApiError('The response could not be confirmed.', 'UNCONFIRMED')
  return body
}

export const profileApi = {
  load: (signal, editContext) => profileRequest(withContext({ signal }, editContext)),
  save: ({ preferredName, academicInterests, careerGoal }, signal, editContext) =>
    profileRequest(withContext(jsonOptions('PATCH', { preferredName, academicInterests, careerGoal }, signal), editContext)),
  async history(signal, editContext) {
    const body = await request('/api/profile/history', withContext({ signal }, editContext))
    if (!Array.isArray(body?.events) || !body.events.every((event) =>
      typeof event?.id === 'string' && typeof event.changedAt === 'string' &&
      Number.isFinite(Date.parse(event.changedAt)) &&
      Array.isArray(event.changedFields) && event.changedFields.every((field) => typeof field === 'string'))) {
      throw new ProfileApiError('The history response could not be confirmed.', 'UNCONFIRMED')
    }
    return body.events
  },
}

export const sessionApi = {
  async check(signal) {
    return request('/api/auth/session', { signal }, readSession)
  },
  async signIn(email, password) {
    const session = await request('/api/auth/sign-in', jsonOptions('POST', { email, password }), readSession)
    if (!session.authenticated) throw new ProfileApiError('Sign-in could not be confirmed.', 'UNCONFIRMED')
    return session
  },
  async signOut(editContext) {
    if (await request('/api/auth/sign-out', withContext({ method: 'POST' }, editContext)) !== undefined) {
      throw new ProfileApiError('Sign-out could not be confirmed.', 'UNCONFIRMED')
    }
  },
}

export function productRequest(path, method, body, signal, editContext) {
  const options = body === undefined ? { method, signal } : jsonOptions(method, body, signal)
  return request(`/api/product/${path}`, withContext(options, editContext))
}

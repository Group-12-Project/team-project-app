import { isProfile } from './profileService.js'

export class ProfileApiError extends Error {
  constructor(message, code, fields, status) {
    super(message)
    this.code = code
    this.fields = fields
    this.status = status
  }
}

async function request(path, options) {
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
  return body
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
  load: (signal) => profileRequest({ signal }),
  save: ({ preferredName, academicInterests, careerGoal }, signal) =>
    profileRequest(jsonOptions('PATCH', { preferredName, academicInterests, careerGoal }, signal)),
  async history(signal) {
    const body = await request('/api/profile/history', { signal })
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
    const body = await request('/api/auth/session', { signal })
    if (typeof body?.authenticated !== 'boolean') throw new ProfileApiError('The session could not be confirmed.', 'UNCONFIRMED')
    return body.authenticated
  },
  async signIn(email, password) {
    const body = await request('/api/auth/sign-in', jsonOptions('POST', { email, password }))
    if (body?.authenticated !== true) throw new ProfileApiError('Sign-in could not be confirmed.', 'UNCONFIRMED')
  },
  async signOut() {
    if (await request('/api/auth/sign-out', { method: 'POST' }) !== undefined) {
      throw new ProfileApiError('Sign-out could not be confirmed.', 'UNCONFIRMED')
    }
  },
}

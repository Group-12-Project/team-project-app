import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AccountIdentity } from '../auth/session.ts'
import { ProfileError } from '../profile/errors.ts'
import { readJson } from '../json.ts'

export function send(response: ServerResponse, data: unknown, status = 200) {
  response.writeHead(status).end(JSON.stringify(data))
}

export function method(request: IncomingMessage, response: ServerResponse, ...allowed: string[]) {
  if (allowed.includes(request.method ?? '')) return
  response.setHeader('Allow', allowed.join(', '))
  throw new ProfileError(405, 'INVALID_REQUEST', 'This method is unavailable for the route.')
}

export function role(identity: AccountIdentity, allowed: AccountIdentity['role']) {
  if (identity.role !== allowed) throw new ProfileError(403, 'FORBIDDEN', `${allowed === 'advisor' ? 'An advisor' : 'A student'} account is required.`)
}

export function id(value: unknown): bigint {
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,18}$/.test(value) || BigInt(value) > 9223372036854775807n) {
    throw new ProfileError(400, 'INVALID_REQUEST', 'Use a valid record ID.')
  }
  return BigInt(value)
}

export function missing(message = 'Record not found.'): never {
  throw new ProfileError(404, 'NOT_FOUND', message)
}

export function invalid(field: string, message: string): never {
  throw new ProfileError(422, 'VALIDATION_ERROR', 'Check the supplied fields.', { [field]: message })
}

export function text(value: unknown, field: string, min: number, max: number) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    invalid(field, `Use ${min}–${max} characters.`)
  }
  return value.trim()
}

export async function body(request: IncomingMessage, ...fields: string[]): Promise<Record<string, unknown>> {
  const value = await readJson(request)
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ProfileError(400, 'INVALID_REQUEST', 'Send a JSON object.')
  }
  const forbidden = Object.keys(value).find((field) => !fields.includes(field))
  if (forbidden) throw new ProfileError(400, 'FIELD_NOT_ALLOWED', 'This field cannot be changed.', { [forbidden]: 'Field is read-only.' })
  return value as Record<string, unknown>
}

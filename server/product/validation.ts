import { ProfileError } from '../profile/errors.ts'
import type { users_role } from '../generated/prisma/enums.ts'

export interface ProductAccount { userId: bigint; role: users_role }

export function forbid(message = 'This area is unavailable to your account.') {
  return new ProfileError(403, 'FORBIDDEN', message)
}

export function requireRole(account: ProductAccount, role: users_role) {
  if (account.role !== role) throw forbid()
}

export function missing(message: string) {
  return new ProfileError(404, 'NOT_FOUND', message)
}

export function invalid(field: string, message: string) {
  return new ProfileError(422, 'VALIDATION_ERROR', message, { [field]: message })
}

export function fields(body: unknown, allowed: string[]): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid('form', 'Enter valid form data.')
  const data = body as Record<string, unknown>
  if (Object.keys(data).some((field) => !allowed.includes(field))) throw invalid('form', 'An unsupported field was supplied.')
  return data
}

export function identifier(value: unknown, field = 'id') {
  if (typeof value !== 'string' || !/^[1-9]\d{0,17}$/.test(value)) throw invalid(field, 'Choose a valid record.')
  return BigInt(value)
}

export function inputText(value: unknown, field: string, max: number, min = 1) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    throw invalid(field, min === 0 ? `Enter no more than ${max} characters.` : `Enter ${min}–${max} characters.`)
  }
  return value.trim()
}

export function inputChoice<T extends string>(value: unknown, field: string, choices: readonly T[]): T {
  const result = choices.find((choice) => choice === value)
  if (!result) throw invalid(field, 'Choose one of the listed options.')
  return result
}

export function inputTime(value: unknown, field: string) {
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw invalid(field, 'Enter a time in hours and minutes.')
  }
  return new Date(`1970-01-01T${value}:00Z`)
}

export function timeLabel(value: Date | null) {
  return value?.toISOString().slice(11, 16) ?? null
}

export function dateLabel(value: Date | null) {
  return value?.toISOString().slice(0, 10) ?? null
}

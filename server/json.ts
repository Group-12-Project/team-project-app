import type { IncomingMessage } from 'node:http'
import { ProfileError } from './profile/errors.ts'

export async function readJson(request: IncomingMessage): Promise<unknown> {
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new ProfileError(400, 'INVALID_REQUEST', 'Send the request as application/json.')
  }
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size <= 16 * 1024) chunks.push(buffer)
  }
  if (size > 16 * 1024) throw new ProfileError(400, 'INVALID_REQUEST', 'The request is too large.')
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  catch { throw new ProfileError(400, 'INVALID_REQUEST', 'The request contains malformed JSON.') }
}

import type { IncomingMessage, ServerResponse } from 'node:http'
import { ProfileError, profileFailure } from './errors.ts'
import { readJson } from '../json.ts'
interface ProfileHandlerRepository { get(): Promise<unknown>; update(input: unknown): Promise<unknown> }

export async function handleProfileRequest(request: IncomingMessage, response: ServerResponse, repository: ProfileHandlerRepository) {
  try {
    if (new URL(request.url ?? '/', 'http://localhost').search) {
      throw new ProfileError(400, 'INVALID_REQUEST', 'Profile selection parameters are not supported.')
    }
    if (request.method === 'GET') {
      const profile = await repository.get()
      response.writeHead(200).end(JSON.stringify(profile))
      return
    }
    if (request.method !== 'PATCH') {
      response.setHeader('Allow', 'GET, PATCH')
      throw new ProfileError(405, 'INVALID_REQUEST', 'Use GET or PATCH for this resource.')
    }
    const body = await readJson(request)
    const profile = await repository.update(body)
    response.writeHead(200).end(JSON.stringify(profile))
  } catch (error) {
    sendProfileError(response, error)
  }
}

export function sendProfileError(response: ServerResponse, error: unknown) {
  const safe = profileFailure(error)
  response.writeHead(safe.status).end(JSON.stringify({ error: {
    code: safe.code, message: safe.message, ...(safe.fields && { fields: safe.fields }),
  } }))
}

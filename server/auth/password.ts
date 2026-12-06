import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const deriveKey = promisify(scrypt)

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  const key = await deriveKey(password, salt, 64) as Buffer
  return `${salt}:${key.toString('hex')}`
}

export async function verifyPassword(password: string, storedHash: string | null) {
  const validHash = storedHash && /^[0-9a-f]{32}:[0-9a-f]{128}$/.test(storedHash)
  const [salt, digest] = validHash ? storedHash.split(':') : ['0'.repeat(32), '0'.repeat(128)]
  const key = await deriveKey(password, salt, 64) as Buffer
  return timingSafeEqual(key, Buffer.from(digest, 'hex')) && Boolean(validHash)
}

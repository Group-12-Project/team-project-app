import { createServer } from 'node:http'
import type { PrismaClient } from './generated/prisma/client.ts'
import { createRoleAwareProfileRepository, createProfileRepository, DEMO_PROFILE, type ProfileIdentity } from './profile/repository.ts'
import { createSessions, requireSameOrigin, sessionContextHeader } from './auth/session.ts'
import { catalogRoutes } from './features/catalog.ts'
import { plannerRoutes, preferencesRoutes } from './features/planner.ts'
import { goalsRoutes, recommendations, skillsRoutes } from './features/guidance.ts'
import { method, role, send } from './features/http.ts'
import { advisorRoutes } from './features/advisor.ts'
import { handleProduct } from './product/http.ts'
import { ProfileError } from './profile/errors.ts'
import { sendProfileError, handleProfileRequest } from './profile/http.ts'

export interface BackendOptions {
  sessions?: { secureCookies: boolean }
  demoProfileEnabled?: boolean
  profileIdentity?: ProfileIdentity
}

export function startBackend(prisma: PrismaClient, port: number, host: string, options: BackendOptions = {}) {
  const sessions = options.sessions && createSessions(prisma, options.sessions.secureCookies)
  const demoProfiles = options.demoProfileEnabled && createProfileRepository(prisma, options.profileIdentity ?? DEMO_PROFILE)
  const server = createServer(async (request, response) => {
    response.setHeader('Content-Type', 'application/json')
    response.setHeader('Cache-Control', 'no-store')
    try {
      const url = new URL(request.url ?? '/', 'http://localhost')
      if (sessions && ['/api/auth/sign-in', '/api/auth/sign-out', '/api/auth/session'].includes(url.pathname)) {
        await sessions.handle(url.pathname, request, response)
        return
      }
      if (sessions && url.pathname.startsWith('/api/product/')) {
        const identity = await sessions.identity(request)
        if (!identity) throw new ProfileError(401, 'AUTH_REQUIRED', 'Sign in to continue.')
        sessions.requireContext(request)
        if (request.method !== 'GET') requireSameOrigin(request)
        await handleProduct(prisma, identity, url, request, response)
        return
      }
      const feature = /^\/api\/(advisor|courses|planner|preferences|goals|recommendations|skills|student\/profile)(?:\/|$)/.exec(url.pathname)?.[1]
      if (sessions && feature) {
        const identity = await sessions.identity(request)
        if (!identity) throw new ProfileError(401, 'AUTH_REQUIRED', 'Sign in to continue.')
        const writes = request.method !== 'GET'
        if (writes || request.headers[sessionContextHeader.toLowerCase()] !== undefined) sessions.requireContext(request)
        if (writes) requireSameOrigin(request)
        switch (feature) {
          case 'advisor':
            await advisorRoutes(prisma, identity, url, request, response)
            return
          case 'courses':
            await catalogRoutes(prisma, identity, url, request, response)
            return
          case 'planner':
            await plannerRoutes(prisma, identity, url, request, response)
            return
          case 'preferences':
            if (url.pathname !== '/api/preferences') break
            await preferencesRoutes(prisma, identity, request, response)
            return
          case 'goals':
            if (url.pathname !== '/api/goals') break
            await goalsRoutes(prisma, identity, request, response)
            return
          case 'recommendations':
            if (url.pathname !== '/api/recommendations') break
            method(request, response, 'GET')
            await recommendations(prisma, identity, response)
            return
          case 'skills':
            await skillsRoutes(prisma, url, request, response)
            return
          case 'student/profile': {
            if (url.pathname !== '/api/student/profile') break
            role(identity, 'student')
            method(request, response, 'GET', 'PATCH')
            const repository = createRoleAwareProfileRepository(prisma, identity)
            await handleProfileRequest(request, response, repository)
            return
          }
        }
        send(response, { error: { code: 'NOT_FOUND', message: 'Route not found.' } }, 404)
        return
      }
      if (sessions && ['/api/account', '/api/profile', '/api/profile/history'].includes(url.pathname)) {
        const identity = await sessions.identity(request)
        if (!identity) throw new ProfileError(401, 'AUTH_REQUIRED', 'Sign in to continue.')
        // A cookie can change in another tab while this editor still holds an old draft.
        // Reject that draft before selecting a repository or performing any write.
        if (request.method === 'PATCH' || request.headers[sessionContextHeader.toLowerCase()] !== undefined) {
          sessions.requireContext(request)
        }
        if (url.pathname === '/api/account') {
          if (request.method !== 'GET') {
            response.setHeader('Allow', 'GET')
            throw new ProfileError(405, 'INVALID_REQUEST', 'Use GET for this resource.')
          }
          response.writeHead(200).end(JSON.stringify({ role: identity.role, studentStatus: identity.studentStatus }))
          return
        }
        if (identity.role !== 'student') throw new ProfileError(403, 'FORBIDDEN', 'A student account is required.')
        if (url.pathname === '/api/profile') {
          if (request.method === 'PATCH') requireSameOrigin(request)
          await handleProfileRequest(request, response, createProfileRepository(prisma, identity))
          return
        }
        if (request.method !== 'GET') {
          response.setHeader('Allow', 'GET')
          throw new ProfileError(405, 'INVALID_REQUEST', 'Use GET for this resource.')
        }
        if (url.search) throw new ProfileError(400, 'INVALID_REQUEST', 'Profile selection parameters are not supported.')
        const rows = await prisma.profile_change_events.findMany({
          where: { profile_user_id: identity.userId },
          orderBy: { id: 'desc' },
          take: 100,
          select: { id: true, changed_at: true, changed_fields: true },
        })
        response.writeHead(200).end(JSON.stringify({
          events: rows.map((row) => ({
            id: row.id.toString(), changedAt: row.changed_at.toISOString(), changedFields: row.changed_fields,
          })),
        }))
        return
      }
      if (demoProfiles && url.pathname === '/api/profile') {
        await handleProfileRequest(request, response, demoProfiles)
        return
      }
    } catch (error) {
      sendProfileError(response, error)
      return
    }
    if (request.method === 'GET' && request.url === '/health') {
      response.writeHead(200).end(JSON.stringify({ status: 'ok' }))
      return
    }
    if (request.method !== 'GET' || request.url !== '/health/db') {
      response.writeHead(404).end(JSON.stringify({ error: 'Not found' }))
      return
    }
    try {
      await prisma.$queryRaw`SELECT 1`
      response.writeHead(200).end(JSON.stringify({ database: 'connected' }))
    } catch {
      response.writeHead(503).end(JSON.stringify({ database: 'unavailable' }))
    }
  })
  server.requestTimeout = 15000

  server.listen(port, host, () => {
    console.log('Backend ready; GET /health checks the server and /health/db checks database access.')
  })

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      server.close(async () => {
        await prisma.$disconnect()
        process.exit(0)
      })
    })
  }

  return server
}

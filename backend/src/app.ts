import 'zod/compile'
import { OpenAPIHono, createRoute } from '@hono/zod-openapi'
import { apiErrorSchema, healthResponseSchema } from '@manuscript/contracts'
import { except } from 'hono/combine'
import { cors } from 'hono/cors'
import { secureHeaders } from 'hono/secure-headers'
import { dirname, join } from 'node:path'
import type { DbClient } from './db'
import { disabledEmailDelivery, type EmailDelivery } from './email'
import type { AppEnv } from './env'
import { errorResponse, handleError, validationErrorHook } from './http/errors'
import { createReadinessProbe } from './http/readiness'
import { swaggerPage } from './http/swagger'
import { createAuthSecurity, createFixedWindowRateLimit } from './http/security'
import { createAuthModule, type AuthHttpEnv } from './modules/auth'
import { createCatalogModule } from './modules/catalog'
import { createAdministrationModule } from './modules/administration'
import { createRequestsModule } from './modules/requests'
import { createRateLimitStores } from './rate-limit'
import { apiCorsAllowedHeaders, browserUploadExposedHeaders, createPrivateStorage, type PrivateStorageRuntime } from './storage'

export function createApp({ emailDelivery = disabledEmailDelivery, env, prisma, privateStorage }: { emailDelivery?: EmailDelivery; env: AppEnv; prisma: DbClient; privateStorage?: PrivateStorageRuntime }) {
  const storage = privateStorage ?? createPrivateStorage(env)
  const auth = createAuthModule({ db: prisma, emailDelivery, env })
  const adminAuth = createAuthModule({ db: prisma, emailDelivery, env, audience: 'admin' })
  const stores = createRateLimitStores(env, prisma)
  const app = new OpenAPIHono<AuthHttpEnv>({ defaultHook: validationErrorHook })
  app.openAPIRegistry.registerComponent('securitySchemes', 'BearerAuth', { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' })
  app.use(secureHeaders())
  app.use('*', cors({ origin: (origin) => !origin ? env.CORS_ORIGINS[0] ?? null : env.CORS_ORIGINS.includes(origin) ? origin : null, credentials: true, allowHeaders: apiCorsAllowedHeaders, exposeHeaders: browserUploadExposedHeaders, allowMethods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], maxAge: 600 }))
  const security = (policy: 'auth' | 'account', photo = false) => createAuthSecurity({
    bodyLimitBytes: photo ? 6 * 1024 * 1024 : env.AUTH_BODY_LIMIT_BYTES,
    rateLimitMax: env.AUTH_RATE_LIMIT_MAX, rateLimitWindowSeconds: env.AUTH_RATE_LIMIT_WINDOW_SECONDS,
    store: stores(policy), trustedProxy: env.TRUSTED_PROXY,
  })
  for (const middleware of security('auth')) app.use('/api/auth/*', middleware)
  app.use('/api/*', except(['/api/auth/*', '/api/admin/photos'], ...security('account')))
  for (const middleware of security('account', true)) app.use('/api/admin/photos', middleware)
  app.use('/api/admin/*', adminAuth.requireAuth, adminAuth.requireAdmin, createFixedWindowRateLimit<AuthHttpEnv>({
    errorMessage: 'Слишком много административных запросов', key: (c) => c.var.user.id,
    max: env.ADMIN_USERS_READ_RATE_LIMIT_MAX, windowSeconds: env.ADMIN_USERS_READ_RATE_LIMIT_WINDOW_SECONDS, store: stores('admin-users-read'),
  }))
  const catalog = createCatalogModule({ db: prisma, storage: storage.storage, requireAuth: auth.requireAuth, requireAdminAuth: adminAuth.requireAuth, requireAdmin: adminAuth.requireAdmin })
  app.route('/api/auth/admin', adminAuth.routes)
  app.route('/api/auth', auth.routes)
  app.route('/api/catalog', catalog.publicRoutes)
  app.route('/api/favorites', catalog.favoriteRoutes)
  const requests = createRequestsModule({ db: prisma, requireAuth: auth.requireAuth })
  app.route('/api/requests', requests.client)
  app.route('/api/admin/requests', requests.admin)
  app.route('/api/admin', catalog.adminRoutes)
  app.route('/api/admin', createAdministrationModule({ db: prisma, requireAuth: adminAuth.requireAuth, requireAdmin: adminAuth.requireAdmin }))
  if (storage.httpRoutes) app.route('/storage', storage.httpRoutes)
  app.get('/', (c) => c.json({ name: 'Манускрипт чая', status: 'ok' }))
  for (const path of ['/health', '/health/live']) {
    app.openapi(createRoute({ method: 'get', path, tags: ['Состояние сервиса'], responses: { 200: { description: 'API запущен', content: { 'application/json': { schema: healthResponseSchema } } } } }), (c) => c.json({ status: 'ok' as const }, 200))
  }
  const databaseReady = createReadinessProbe({ check: () => prisma.$queryRaw`SELECT 1`, windowMs: 1000 })
  app.openapi(createRoute({ method: 'get', path: '/health/ready', tags: ['Состояние сервиса'], responses: {
    200: { description: 'База доступна', content: { 'application/json': { schema: healthResponseSchema } } },
    503: { description: 'База недоступна', content: { 'application/json': { schema: apiErrorSchema } } },
  } }), async (c) => await databaseReady() ? c.json({ status: 'ok' as const }, 200) : c.json(errorResponse('INTERNAL_ERROR', 'База данных недоступна'), 503))
  const document = () => app.getOpenAPIDocument({ openapi: '3.0.0', info: { title: 'Манускрипт чая — API', version: '1.0.0' } })
  app.get('/openapi/client.json', (c) => {
    c.header('Cache-Control', 'no-store')
    const full = document()
    return c.json({ ...full, paths: Object.fromEntries(Object.entries(full.paths ?? {}).filter(([path]) => !path.startsWith('/api/admin') && !path.startsWith('/api/auth/admin'))) })
  })
  app.get('/openapi/admin.json', (c) => { c.header('Cache-Control', 'no-store'); return c.json(document()) })
  app.get('/openapi.json', (c) => c.redirect('/openapi/admin.json'))
  const assets = dirname(Bun.resolveSync('swagger-ui-dist/package.json', import.meta.dir))
  app.get('/docs/assets/:file', (c) => {
    const file = c.req.param('file')
    if (!['swagger-ui.css', 'swagger-ui-bundle.js'].includes(file)) return c.notFound()
    return new Response(Bun.file(join(assets, file)), { headers: { 'Content-Type': file.endsWith('.css') ? 'text/css' : 'application/javascript', 'Cache-Control': 'public, max-age=86400' } })
  })
  app.get('/docs/client', (c) => c.html(swaggerPage('client')))
  app.get('/docs/admin', (c) => c.html(swaggerPage('admin')))
  app.notFound((c) => c.json(errorResponse('NOT_FOUND', 'Маршрут не найден'), 404))
  app.onError(handleError)
  return app
}
export type AppType = ReturnType<typeof createApp>


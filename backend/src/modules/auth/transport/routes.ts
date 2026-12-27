import { authSessionConfig, type AuthAudience, apiErrorSchema, changePasswordRequestSchema, cookieAuthResponseSchema, cookieLogoutRequestSchema, cookieRefreshRequestSchema, cookieRefreshResponseSchema, loginRequestSchema, meResponseSchema, registerRequestSchema, successSchema } from '@manuscript/contracts'
import { createRoute, OpenAPIHono } from '@hono/zod-openapi'
import type { Context, MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { AppEnv } from '../../../env'
import { AppError, validationErrorHook } from '../../../http/errors'
import { clientAddress } from '../../../http/security'
import type { AuthService } from '../application/auth-service'
import { userDtoFromPrincipal } from '../domain/user'
import { executeAuth } from './errors'
import type { AuthHttpEnv } from './middleware'

const errors = {
  400: { description: 'Некорректные данные', content: { 'application/json': { schema: apiErrorSchema } } },
  401: { description: 'Требуется вход или неверные данные', content: { 'application/json': { schema: apiErrorSchema } } },
  403: { description: 'Доступ запрещён', content: { 'application/json': { schema: apiErrorSchema } } },
  409: { description: 'Никнейм или почта уже заняты', content: { 'application/json': { schema: apiErrorSchema } } },
  413: { description: 'Слишком большой запрос', content: { 'application/json': { schema: apiErrorSchema } } },
  429: { description: 'Слишком много запросов', content: { 'application/json': { schema: apiErrorSchema } } },
}
const security = [{ BearerAuth: [] }]

export function createAuthRoutes({ audience, env, requireAuth, service }: { audience: AuthAudience; env: AppEnv; requireAuth: MiddlewareHandler<AuthHttpEnv>; service: AuthService }) {
  const cookieName = authSessionConfig[audience].cookieName
  const routes = new OpenAPIHono<AuthHttpEnv>({ defaultHook: validationErrorHook })
  if (audience === 'client') routes.openapi(createRoute({
    method: 'post', path: '/register', tags: ['Авторизация'], summary: 'Регистрация клиента и вход',
    request: { body: { required: true, content: { 'application/json': { schema: registerRequestSchema } } } },
    responses: { ...errors, 201: { description: 'Аккаунт создан, сессия открыта', content: { 'application/json': { schema: cookieAuthResponseSchema } } } },
  }), async (c) => {
    assertOrigin(c, env)
    const result = await executeAuth(() => service.register(c.req.valid('json'), metadata(c, env)))
    setRefreshCookie(c, result.refreshToken, env, audience)
    return c.json({ user: result.user, accessToken: result.accessToken }, 201)
  })
  routes.openapi(createRoute({
    method: 'post', path: '/login', tags: ['Авторизация'], summary: 'Вход по никнейму с учётом регистра',
    request: { body: { required: true, content: { 'application/json': { schema: loginRequestSchema } } } },
    responses: { ...errors, 200: { description: 'Вход выполнен', content: { 'application/json': { schema: cookieAuthResponseSchema } } } },
  }), async (c) => {
    assertOrigin(c, env)
    const result = await executeAuth(() => service.login(c.req.valid('json'), metadata(c, env)))
    setRefreshCookie(c, result.refreshToken, env, audience)
    return c.json({ user: result.user, accessToken: result.accessToken }, 200)
  })
  routes.openapi(createRoute({
    method: 'post', path: '/refresh', tags: ['Авторизация'], summary: 'Обновление сессии через HttpOnly cookie',
    request: { body: { content: { 'application/json': { schema: cookieRefreshRequestSchema } } } },
    responses: { ...errors, 200: { description: 'Сессия обновлена', content: { 'application/json': { schema: cookieRefreshResponseSchema } } } },
  }), async (c) => {
    assertOrigin(c, env)
    const result = await executeAuth(() => service.refresh(getCookie(c, cookieName), metadata(c, env)))
    setRefreshCookie(c, result.refreshToken, env, audience)
    return c.json({ accessToken: result.accessToken }, 200)
  })
  routes.openapi(createRoute({
    method: 'post', path: '/logout', tags: ['Авторизация'], summary: 'Завершить браузерную сессию',
    request: { body: { content: { 'application/json': { schema: cookieLogoutRequestSchema } } } },
    responses: { ...errors, 204: { description: 'Выход выполнен' } },
  }), async (c) => {
    assertOrigin(c, env)
    await executeAuth(() => service.logout(getCookie(c, cookieName)))
    deleteCookie(c, cookieName, cookieOptions(env, audience))
    return c.body(null, 204)
  })
  routes.use('/me', requireAuth)
  routes.openapi(createRoute({
    method: 'get', path: '/me', tags: ['Авторизация'], summary: 'Текущий пользователь', security,
    responses: { ...errors, 200: { description: 'Пользователь', content: { 'application/json': { schema: meResponseSchema } } } },
  }), (c) => c.json({ user: userDtoFromPrincipal(c.var.user) }, 200))
  routes.use('/password', requireAuth)
  routes.openapi(createRoute({
    method: 'post', path: '/password', tags: ['Авторизация'], summary: 'Сменить пароль и завершить прежние сессии', security,
    request: { body: { required: true, content: { 'application/json': { schema: changePasswordRequestSchema } } } },
    responses: { ...errors, 200: { description: 'Пароль изменён, требуется повторный вход', content: { 'application/json': { schema: successSchema } } } },
  }), async (c) => {
    await executeAuth(() => service.changePassword(c.var.user, c.req.valid('json')))
    deleteCookie(c, cookieName, cookieOptions(env, audience))
    return c.json({ success: true as const }, 200)
  })
  return routes
}

function metadata(c: Context, env: AppEnv) {
  const ipAddress = clientAddress(c, env.TRUSTED_PROXY)
  return { userAgent: c.req.header('user-agent'), ipAddress: ipAddress === 'unknown' ? undefined : ipAddress }
}

function assertOrigin(c: Context, env: AppEnv) {
  if (!env.COOKIE_SECURE) return
  const origin = c.req.header('origin')
  if (origin && env.CORS_ORIGINS.includes(origin)) return
  throw new AppError(403, 'FORBIDDEN', 'Требуется доверенный Origin')
}

function cookieOptions(env: AppEnv, audience: AuthAudience) {
  return { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: env.COOKIE_SECURE ? 'None' as const : 'Lax' as const, path: authSessionConfig[audience].path }
}

function setRefreshCookie(c: Context, token: string, env: AppEnv, audience: AuthAudience) {
  setCookie(c, authSessionConfig[audience].cookieName, token, { ...cookieOptions(env, audience), maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86400 })
}


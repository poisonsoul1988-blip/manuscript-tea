import { adminPasswordSchema, adminUserCreateSchema, adminUserInputSchema, adminUserListSchema, apiErrorSchema, identifierParamsSchema, meResponseSchema, successSchema } from '@manuscript/contracts'
import { createRoute, OpenAPIHono } from '@hono/zod-openapi'
import type { MiddlewareHandler } from 'hono'
import type { DbClient } from '../../db'
import { validationErrorHook } from '../../http/errors'
import type { AuthHttpEnv } from '../auth'
import { AdministrationService } from './service'

const security = [{ BearerAuth: [] }]
const errors = {
  400: { description: 'Некорректные данные', content: { 'application/json': { schema: apiErrorSchema } } },
  401: { description: 'Требуется вход', content: { 'application/json': { schema: apiErrorSchema } } },
  403: { description: 'Недостаточно прав', content: { 'application/json': { schema: apiErrorSchema } } },
  404: { description: 'Пользователь не найден', content: { 'application/json': { schema: apiErrorSchema } } },
  409: { description: 'Никнейм или почта заняты, либо останется без мастера', content: { 'application/json': { schema: apiErrorSchema } } },
}

export function createAdministrationModule(options: { db: DbClient; requireAuth: MiddlewareHandler<AuthHttpEnv>; requireAdmin: MiddlewareHandler<AuthHttpEnv> }) {
  const service = new AdministrationService(options.db)
  const routes = new OpenAPIHono<AuthHttpEnv>({ defaultHook: validationErrorHook })
  routes.use('*', options.requireAuth, options.requireAdmin)
  routes.openapi(createRoute({
    method: 'get', path: '/users', security, tags: ['Управление пользователями'], summary: 'Все пользователи',
    responses: { ...errors, 200: { description: 'Пользователи', content: { 'application/json': { schema: adminUserListSchema } } } },
  }), async (c) => c.json(await service.list(), 200))
  routes.openapi(createRoute({
    method: 'post', path: '/users', security, tags: ['Управление пользователями'], summary: 'Создать клиента, саппорта или мастера в пределах своих прав',
    request: { body: { required: true, content: { 'application/json': { schema: adminUserCreateSchema } } } },
    responses: { ...errors, 201: { description: 'Пользователь создан', content: { 'application/json': { schema: meResponseSchema } } } },
  }), async (c) => c.json(await service.create(c.var.user.id, c.req.valid('json')), 201))
  routes.openapi(createRoute({
    method: 'put', path: '/users/{id}', security, tags: ['Управление пользователями'], summary: 'Изменить данные и роль пользователя',
    request: { params: identifierParamsSchema, body: { required: true, content: { 'application/json': { schema: adminUserInputSchema } } } },
    responses: { ...errors, 200: { description: 'Пользователь сохранён', content: { 'application/json': { schema: meResponseSchema } } } },
  }), async (c) => c.json(await service.update(c.var.user.id, c.req.valid('param').id, c.req.valid('json')), 200))
  routes.openapi(createRoute({
    method: 'post', path: '/users/{id}/password', security, tags: ['Управление пользователями'], summary: 'Установить пароль и завершить сессии пользователя',
    request: { params: identifierParamsSchema, body: { required: true, content: { 'application/json': { schema: adminPasswordSchema } } } },
    responses: { ...errors, 200: { description: 'Пароль установлен', content: { 'application/json': { schema: successSchema } } } },
  }), async (c) => c.json(await service.password(c.var.user.id, c.req.valid('param').id, c.req.valid('json').password), 200))
  return routes
}

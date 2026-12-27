import { apiErrorSchema, catalogInputSchema, catalogListSchema, catalogQuerySchema, catalogResponseSchema, identifierParamsSchema, photoResponseSchema, successSchema } from '@manuscript/contracts'
import { createRoute, OpenAPIHono } from '@hono/zod-openapi'
import type { MiddlewareHandler } from 'hono'
import type { DbClient } from '../../db'
import { AppError, validationErrorHook } from '../../http/errors'
import type { PrivateStorage } from '../../storage'
import type { AuthHttpEnv } from '../auth'
import { CatalogService } from './service'

const security = [{ BearerAuth: [] }]
const errors = {
  400: { description: 'Некорректные данные', content: { 'application/json': { schema: apiErrorSchema } } },
  401: { description: 'Требуется вход', content: { 'application/json': { schema: apiErrorSchema } } },
  403: { description: 'Недостаточно прав', content: { 'application/json': { schema: apiErrorSchema } } },
  404: { description: 'Не найдено', content: { 'application/json': { schema: apiErrorSchema } } },
}

export function createCatalogModule(options: { db: DbClient; storage: PrivateStorage; requireAuth: MiddlewareHandler<AuthHttpEnv>; requireAdminAuth: MiddlewareHandler<AuthHttpEnv>; requireAdmin: MiddlewareHandler<AuthHttpEnv> }) {
  const service = new CatalogService(options.db, options.storage)
  const publicRoutes = new OpenAPIHono<AuthHttpEnv>({ defaultHook: validationErrorHook })
  const adminRoutes = new OpenAPIHono<AuthHttpEnv>({ defaultHook: validationErrorHook })
  const favoriteRoutes = new OpenAPIHono<AuthHttpEnv>({ defaultHook: validationErrorHook })
  publicRoutes.openapi(createRoute({
    method: 'get', path: '/', tags: ['Каталоги'], summary: 'Опубликованные карточки выбранного каталога', request: { query: catalogQuerySchema },
    responses: { ...errors, 200: { description: 'Карточки; мероприятия только предстоящие', content: { 'application/json': { schema: catalogListSchema } } } },
  }), async (c) => c.json(await service.list(c.req.valid('query').kind), 200))
  publicRoutes.openapi(createRoute({
    method: 'get', path: '/photos/{id}', tags: ['Каталоги'], summary: 'Фотография опубликованной карточки', request: { params: identifierParamsSchema },
    responses: { ...errors, 200: { description: 'Изображение WebP', content: { 'image/webp': { schema: { type: 'string', format: 'binary' } } } } },
  }), async (c) => new Response(new Uint8Array(await service.photo(c.req.valid('param').id, false)), { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=60' } }))
  publicRoutes.openapi(createRoute({
    method: 'get', path: '/{id}', tags: ['Каталоги'], summary: 'Опубликованная карточка', request: { params: identifierParamsSchema },
    responses: { ...errors, 200: { description: 'Карточка', content: { 'application/json': { schema: catalogResponseSchema } } } },
  }), async (c) => c.json(await service.get(c.req.valid('param').id), 200))
  adminRoutes.use('*', options.requireAdminAuth, options.requireAdmin)
  adminRoutes.openapi(createRoute({
    method: 'get', path: '/catalog', tags: ['Управление каталогами'], summary: 'Все карточки, включая черновики', security, request: { query: catalogQuerySchema },
    responses: { ...errors, 200: { description: 'Карточки', content: { 'application/json': { schema: catalogListSchema } } } },
  }), async (c) => c.json(await service.list(c.req.valid('query').kind, true), 200))
  adminRoutes.openapi(createRoute({
    method: 'post', path: '/catalog', tags: ['Управление каталогами'], summary: 'Создать карточку', security,
    request: { body: { required: true, content: { 'application/json': { schema: catalogInputSchema } } } },
    responses: { ...errors, 201: { description: 'Карточка создана', content: { 'application/json': { schema: catalogResponseSchema } } } },
  }), async (c) => c.json(await service.save(c.req.valid('json')), 201))
  adminRoutes.openapi(createRoute({
    method: 'put', path: '/catalog/{id}', tags: ['Управление каталогами'], summary: 'Изменить, опубликовать или архивировать карточку', security,
    request: { params: identifierParamsSchema, body: { required: true, content: { 'application/json': { schema: catalogInputSchema } } } },
    responses: { ...errors, 200: { description: 'Карточка сохранена', content: { 'application/json': { schema: catalogResponseSchema } } } },
  }), async (c) => c.json(await service.save(c.req.valid('json'), c.req.valid('param').id), 200))
  adminRoutes.openapi(createRoute({
    method: 'post', path: '/photos', tags: ['Фотографии'], summary: 'Загрузить JPEG, PNG или WebP до 5 МБ', security,
    request: { body: { required: true, content: { 'multipart/form-data': { schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } } } } } },
    responses: { ...errors, 201: { description: 'Фотография загружена', content: { 'application/json': { schema: photoResponseSchema } } } },
  }), async (c) => {
    const form = await c.req.parseBody()
    if (!(form.file instanceof File)) throw new AppError(400, 'BAD_REQUEST', 'Выберите изображение')
    return c.json(await service.upload(form.file), 201)
  })
  adminRoutes.openapi(createRoute({
    method: 'get', path: '/photos/{id}', tags: ['Фотографии'], summary: 'Просмотр фотографии, включая черновики', security, request: { params: identifierParamsSchema },
    responses: { ...errors, 200: { description: 'Изображение WebP', content: { 'image/webp': { schema: { type: 'string', format: 'binary' } } } } },
  }), async (c) => new Response(new Uint8Array(await service.photo(c.req.valid('param').id, true)), { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'no-store' } }))
  favoriteRoutes.use('*', options.requireAuth)
  favoriteRoutes.openapi(createRoute({
    method: 'get', path: '/', tags: ['Избранное'], summary: 'Собственное избранное', security,
    responses: { ...errors, 200: { description: 'Чаи', content: { 'application/json': { schema: catalogListSchema } } } },
  }), async (c) => c.json(await service.favorites(c.var.user.id), 200))
  favoriteRoutes.openapi(createRoute({
    method: 'put', path: '/{id}', tags: ['Избранное'], summary: 'Добавить чай в своё избранное', security, request: { params: identifierParamsSchema },
    responses: { ...errors, 200: { description: 'Добавлено', content: { 'application/json': { schema: successSchema } } } },
  }), async (c) => c.json(await service.addFavorite(c.var.user.id, c.req.valid('param').id), 200))
  favoriteRoutes.openapi(createRoute({
    method: 'delete', path: '/{id}', tags: ['Избранное'], summary: 'Удалить чай из своего избранного', security, request: { params: identifierParamsSchema },
    responses: { ...errors, 200: { description: 'Удалено', content: { 'application/json': { schema: successSchema } } } },
  }), async (c) => c.json(await service.removeFavorite(c.var.user.id, c.req.valid('param').id), 200))
  return { publicRoutes, adminRoutes, favoriteRoutes }
}

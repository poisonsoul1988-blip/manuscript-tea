import { createRoute, OpenAPIHono } from '@hono/zod-openapi'
import { apiErrorSchema, attendanceInputSchema, availabilityQuerySchema, availabilitySchema, bookingInputSchema, draftItemInputSchema, identifierParamsSchema, orderInputSchema, participantsInputSchema, requestListSchema, requestQuerySchema, requestResponseSchema, requestStatusInputSchema, successSchema } from '@manuscript/contracts'
import type { MiddlewareHandler } from 'hono'
import type { DbClient } from '../../db'
import { validationErrorHook } from '../../http/errors'
import type { AuthHttpEnv } from '../auth'
import { RequestService } from './service'

const security = [{ BearerAuth: [] }]
const errors = Object.fromEntries([400, 401, 403, 404, 409].map((status) => [status, { description: 'Ошибка заявки', content: { 'application/json': { schema: apiErrorSchema } } }]))
const response = { description: 'Заявка', content: { 'application/json': { schema: requestResponseSchema } } }
const body = <T>(schema: T) => ({ required: true as const, content: { 'application/json': { schema } } })

export function createRequestsModule(options: { db: DbClient; requireAuth: MiddlewareHandler<AuthHttpEnv> }) {
  const service = new RequestService(options.db)
  const client = new OpenAPIHono<AuthHttpEnv>({ defaultHook: validationErrorHook })
  const admin = new OpenAPIHono<AuthHttpEnv>({ defaultHook: validationErrorHook })
  client.use('*', options.requireAuth)
  client.openapi(createRoute({ method: 'get', path: '/', tags: ['Заявки'], security, request: { query: requestQuerySchema }, responses: { ...errors, 200: { description: 'Мои заявки', content: { 'application/json': { schema: requestListSchema } } } } }), async (c) => c.json(await service.list(c.req.valid('query'), c.var.user.id), 200))
  client.openapi(createRoute({ method: 'get', path: '/availability', tags: ['Заявки'], security, request: { query: availabilityQuerySchema }, responses: { ...errors, 200: { description: 'Занятые интервалы', content: { 'application/json': { schema: availabilitySchema } } } } }), async (c) => c.json(await service.availability(c.req.valid('query').itemId, c.req.valid('query').date), 200))
  client.openapi(createRoute({ method: 'post', path: '/draft/items', tags: ['Заявки'], security, request: { body: body(draftItemInputSchema) }, responses: { ...errors, 201: response } }), async (c) => c.json(await service.addTea(c.var.user.id, c.req.valid('json')), 201))
  client.openapi(createRoute({ method: 'put', path: '/{id}', tags: ['Заявки'], security, request: { params: identifierParamsSchema, body: body(orderInputSchema) }, responses: { ...errors, 200: response } }), async (c) => c.json(await service.editOrder(c.req.valid('param').id, c.req.valid('json'), c.var.user.id), 200))
  client.openapi(createRoute({ method: 'delete', path: '/{id}', tags: ['Заявки'], security, request: { params: identifierParamsSchema }, responses: { ...errors, 200: { description: 'Черновик удалён', content: { 'application/json': { schema: successSchema } } } } }), async (c) => c.json(await service.removeDraft(c.req.valid('param').id, c.var.user.id), 200))
  client.openapi(createRoute({ method: 'post', path: '/{id}/submit', tags: ['Заявки'], security, request: { params: identifierParamsSchema }, responses: { ...errors, 200: response } }), async (c) => c.json(await service.submit(c.req.valid('param').id, c.var.user.id), 200))
  client.openapi(createRoute({ method: 'post', path: '/{id}/cancel', tags: ['Заявки'], security, request: { params: identifierParamsSchema }, responses: { ...errors, 200: response } }), async (c) => c.json(await service.status(c.req.valid('param').id, 'cancelled', c.var.user.id), 200))
  client.openapi(createRoute({ method: 'post', path: '/bookings', tags: ['Заявки'], security, request: { body: body(bookingInputSchema) }, responses: { ...errors, 201: response } }), async (c) => c.json(await service.book(c.var.user.id, c.req.valid('json')), 201))
  client.openapi(createRoute({ method: 'post', path: '/attendance', tags: ['Заявки'], security, request: { body: body(attendanceInputSchema) }, responses: { ...errors, 201: response } }), async (c) => c.json(await service.attend(c.var.user.id, c.req.valid('json')), 201))
  admin.openapi(createRoute({ method: 'get', path: '/', tags: ['Обработка заявок'], security, request: { query: requestQuerySchema }, responses: { ...errors, 200: { description: 'Заявки клиентов', content: { 'application/json': { schema: requestListSchema } } } } }), async (c) => c.json(await service.list(c.req.valid('query')), 200))
  admin.openapi(createRoute({ method: 'put', path: '/{id}', tags: ['Обработка заявок'], security, request: { params: identifierParamsSchema, body: body(orderInputSchema) }, responses: { ...errors, 200: response } }), async (c) => c.json(await service.editOrder(c.req.valid('param').id, c.req.valid('json')), 200))
  admin.openapi(createRoute({ method: 'put', path: '/{id}/participants', tags: ['Обработка заявок'], security, request: { params: identifierParamsSchema, body: body(participantsInputSchema) }, responses: { ...errors, 200: response } }), async (c) => c.json(await service.changeParticipants(c.req.valid('param').id, c.req.valid('json').participants), 200))
  admin.openapi(createRoute({ method: 'post', path: '/{id}/status', tags: ['Обработка заявок'], security, request: { params: identifierParamsSchema, body: body(requestStatusInputSchema) }, responses: { ...errors, 200: response } }), async (c) => c.json(await service.status(c.req.valid('param').id, c.req.valid('json').status), 200))
  return { client, admin }
}

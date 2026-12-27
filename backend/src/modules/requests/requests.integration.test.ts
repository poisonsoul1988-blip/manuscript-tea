import { afterAll, beforeEach, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cookieAuthResponseSchema } from '@manuscript/contracts'
import { createApp } from '../../app'
import { createPrisma } from '../../db'
import { loadEnv } from '../../env'
import { deliverTelegramNotification } from './telegram'

const databaseUrl = process.env.TEST_DATABASE_URL
if (!databaseUrl) throw new Error('Use test:backend:integration with PostgreSQL')
const root = await mkdtemp(join(tmpdir(), 'tea-requests-'))
const db = createPrisma(databaseUrl)
const app = createApp({ prisma: db, env: loadEnv({ DATABASE_URL: databaseUrl, JWT_SECRET: 'integration-secret-with-at-least-thirty-two-characters', AUTH_RATE_LIMIT_MAX: '1000', PRIVATE_STORAGE_LOCAL_ROOT: root }) })

async function request(path: string, method = 'GET', body?: unknown, token?: string) {
  return app.request(path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
}
async function account(nickname: string, admin = false) {
  const response = await request('/api/auth/register', 'POST', { nickname, email: nickname + '@example.com', password: 'TestPassword42!' })
  const session = cookieAuthResponseSchema.parse(await response.json())
  if (!admin) return session
  await db.user.update({ where: { id: session.user.id }, data: { role: 'master' } })
  return cookieAuthResponseSchema.parse(await (await request('/api/auth/admin/login', 'POST', { nickname, password: 'TestPassword42!' })).json())
}

describe('customer requests with PostgreSQL', () => {
  beforeEach(async () => {
    await db.$executeRawUnsafe('TRUNCATE TABLE users, catalog_items, task_outbox CASCADE')
  })
  afterAll(async () => { await db.customerRequest.deleteMany(); await db.$disconnect(); await rm(root, { recursive: true, force: true }) })

  test('draft tea order submits once, belongs to its owner and cancellation restores stock once', async () => {
    const user = await account('Reader'); const other = await account('Other')
    const tea = await db.catalogItem.create({ data: { kind: 'tea', name: 'Чай', description: 'Чай', published: true, pricePerGram: '0.125', quantityGrams: 50 } })
    for (const grams of [0, -10, 15, 60]) expect((await request('/api/requests/draft/items', 'POST', { teaId: tea.id, grams, pickup: true, address: '' }, user.accessToken)).status).toBe(grams === 60 ? 409 : 400)
    const added = await request('/api/requests/draft/items', 'POST', { teaId: tea.id, grams: 20, pickup: true, address: '' }, user.accessToken)
    expect(added.status).toBe(201)
    const { item } = await added.json()
    expect(item.total).toBe('2.5')
    expect((await db.catalogItem.findUniqueOrThrow({ where: { id: tea.id } })).quantityGrams).toBe(50)
    expect((await request('/api/requests/' + item.id + '/submit', 'POST', {}, other.accessToken)).status).toBe(404)
    expect((await request('/api/requests/' + item.id + '/submit', 'POST', {}, user.accessToken)).status).toBe(200)
    expect((await request('/api/requests/' + item.id + '/submit', 'POST', {}, user.accessToken)).status).toBe(200)
    expect((await db.catalogItem.findUniqueOrThrow({ where: { id: tea.id } })).quantityGrams).toBe(30)
    expect(await db.taskOutbox.count({ where: { type: 'requests:telegram' } })).toBe(1)
    expect((await request('/api/requests/' + item.id + '/cancel', 'POST', {}, user.accessToken)).status).toBe(200)
    expect((await request('/api/requests/' + item.id + '/cancel', 'POST', {}, user.accessToken)).status).toBe(200)
    expect((await db.catalogItem.findUniqueOrThrow({ where: { id: tea.id } })).quantityGrams).toBe(50)
    expect((await (await request('/api/requests?kind=tea', 'GET', undefined, other.accessToken)).json()).items).toHaveLength(0)
  })

  test('overlapping space bookings are refused and cancellation releases the interval', async () => {
    const user = await account('Reader'); const admin = await account('Master', true)
    const space = await db.catalogItem.create({ data: { kind: 'space', name: 'Павильон', description: 'Зал', published: true, pricePerHour: '20', pricePerDay: '150' } })
    const input = { id: crypto.randomUUID(), itemId: space.id, date: '2035-06-15', startHour: 12, endHour: 14, allDay: false }
    const created = await request('/api/requests/bookings', 'POST', input, user.accessToken)
    expect(created.status).toBe(201)
    const { item } = await created.json()
    expect(item.total).toBe('40')
    expect((await request('/api/requests/bookings', 'POST', input, user.accessToken)).status).toBe(201)
    expect((await request('/api/requests/bookings', 'POST', { ...input, id: crypto.randomUUID(), startHour: 13, endHour: 15 }, user.accessToken)).status).toBe(409)
    expect((await request('/api/admin/requests/' + item.id + '/status', 'POST', { status: 'confirmed' }, admin.accessToken)).status).toBe(200)
    expect((await request('/api/requests/' + item.id + '/cancel', 'POST', {}, user.accessToken)).status).toBe(409)
    expect((await request('/api/admin/requests/' + item.id + '/status', 'POST', { status: 'cancelled' }, admin.accessToken)).status).toBe(200)
    expect((await request('/api/requests/bookings', 'POST', { ...input, id: crypto.randomUUID() }, user.accessToken)).status).toBe(201)
  })

  test('event places are reserved immediately and administrator edits respect capacity', async () => {
    const user = await account('Reader'); const admin = await account('Master', true)
    const event = await db.catalogItem.create({ data: { kind: 'event', name: 'Встреча', description: 'Дегустация', published: true, startsAt: new Date('2035-06-15T16:00:00Z'), capacity: 5, participationPrice: '15' } })
    const created = await request('/api/requests/attendance', 'POST', { id: crypto.randomUUID(), itemId: event.id, participants: 3 }, user.accessToken)
    expect(created.status).toBe(201)
    const { item } = await created.json()
    expect(item.total).toBe('45')
    expect((await request('/api/requests/attendance', 'POST', { id: crypto.randomUUID(), itemId: event.id, participants: 3 }, user.accessToken)).status).toBe(409)
    expect((await request('/api/admin/requests/' + item.id + '/participants', 'PUT', { participants: 6 }, admin.accessToken)).status).toBe(409)
    expect((await request('/api/admin/requests/' + item.id + '/participants', 'PUT', { participants: 4 }, admin.accessToken)).status).toBe(200)
    expect((await request('/api/admin/requests/' + item.id + '/participants', 'PUT', { participants: 2 }, user.accessToken)).status).toBe(401)
    expect((await request('/api/requests/' + item.id + '/cancel', 'POST', {}, user.accessToken)).status).toBe(200)
    expect((await request('/api/requests/attendance', 'POST', { id: crypto.randomUUID(), itemId: event.id, participants: 5 }, user.accessToken)).status).toBe(201)
  })

  test('administrator replaces ordered tea and a rejected edit rolls back both stock changes', async () => {
    const user = await account('Reader'); const admin = await account('Master', true)
    const first = await db.catalogItem.create({ data: { kind: 'tea', name: 'Первый', description: 'Чай', published: true, pricePerGram: '1', quantityGrams: 50 } })
    const second = await db.catalogItem.create({ data: { kind: 'tea', name: 'Второй', description: 'Чай', published: true, pricePerGram: '2', quantityGrams: 30 } })
    const { item } = await (await request('/api/requests/draft/items', 'POST', { teaId: first.id, grams: 20, pickup: true, address: '' }, user.accessToken)).json()
    await request('/api/requests/' + item.id + '/submit', 'POST', {}, user.accessToken)
    expect((await request('/api/admin/requests/' + item.id, 'PUT', { lines: [{ teaId: second.id, grams: 40 }], pickup: true, address: '' }, admin.accessToken)).status).toBe(409)
    expect((await db.catalogItem.findUniqueOrThrow({ where: { id: first.id } })).quantityGrams).toBe(30)
    const edited = await request('/api/admin/requests/' + item.id, 'PUT', { lines: [{ teaId: second.id, grams: 20 }], pickup: true, address: '' }, admin.accessToken)
    expect(edited.status).toBe(200)
    expect((await edited.json()).item.total).toBe('40')
    expect((await db.catalogItem.findUniqueOrThrow({ where: { id: first.id } })).quantityGrams).toBe(50)
    expect((await db.catalogItem.findUniqueOrThrow({ where: { id: second.id } })).quantityGrams).toBe(10)
    expect((await request('/api/admin/requests/' + item.id + '/status', 'POST', { status: 'completed' }, admin.accessToken)).status).toBe(200)
    expect((await request('/api/requests/' + item.id + '/cancel', 'POST', {}, user.accessToken)).status).toBe(409)
  })

  test('all-day booking excludes any hourly booking and filters use Berlin time', async () => {
    const user = await account('Reader'); const admin = await account('Master', true)
    const space = await db.catalogItem.create({ data: { kind: 'space', name: 'Сад', description: 'Зал', published: true, pricePerHour: '20', pricePerDay: '150' } })
    const input = { id: crypto.randomUUID(), itemId: space.id, date: '2035-06-15', startHour: 10, endHour: 11, allDay: true }
    const created = await request('/api/requests/bookings', 'POST', input, user.accessToken)
    expect(created.status).toBe(201)
    const { item } = await created.json()
    expect(item.total).toBe('150')
    expect(item.startsAt).toBe('2035-06-15T08:00:00.000Z')
    expect(item.endsAt).toBe('2035-06-15T20:00:00.000Z')
    expect((await request('/api/requests/bookings', 'POST', { ...input, id: crypto.randomUUID(), allDay: false }, user.accessToken)).status).toBe(409)
    const filtered = await request('/api/admin/requests?' + new URLSearchParams({ kind: 'space', space: 'Сад', from: '2035-06-15T09:00', to: '2035-06-15T11:00' }), 'GET', undefined, admin.accessToken)
    expect(filtered.status).toBe(200)
    expect((await filtered.json()).items).toHaveLength(1)
  })

  test('two clients cannot reserve more event places than capacity and cancellation cannot repeat a release', async () => {
    const user = await account('Reader'); const other = await account('Other')
    const event = await db.catalogItem.create({ data: { kind: 'event', name: 'Встреча', description: 'Чай', published: true, startsAt: new Date('2035-06-15T16:00:00Z'), capacity: 3, participationPrice: '0' } })
    const results = await Promise.all([user, other].map((account) => request('/api/requests/attendance', 'POST', { id: crypto.randomUUID(), itemId: event.id, participants: 2 }, account.accessToken)))
    expect(results.map((response) => response.status).sort()).toEqual([201, 409])
    const catalog = await request('/api/catalog/' + event.id)
    expect((await catalog.json()).item.availablePlaces).toBe(1)
    expect((await request('/api/requests?kind=event')).status).toBe(401)
    expect((await request('/api/admin/requests?kind=event', 'GET', undefined, user.accessToken)).status).toBe(401)
  })

  test('a price change after opening a booking form requires a new quote', async () => {
    const user = await account('Reader')
    const space = await db.catalogItem.create({ data: { kind: 'space', name: 'Зал', description: 'Зал', published: true, pricePerHour: '25', pricePerDay: '150' } })
    const result = await request('/api/requests/bookings', 'POST', { id: crypto.randomUUID(), itemId: space.id, date: '2035-06-15', startHour: 10, endHour: 11, allDay: false, quotedPrice: '20' }, user.accessToken)
    expect(result.status).toBe(409)
    expect((await result.json()).error.code).toBe('PRICE_CHANGED')
    expect(await db.customerRequest.count()).toBe(0)
  })

  test('Telegram delivery uses saved outbox data, retains a failed notification and marks successful delivery', async () => {
    const user = await account('Reader')
    const tea = await db.catalogItem.create({ data: { kind: 'tea', name: 'Чай', description: 'Чай', published: true, pricePerGram: '1', quantityGrams: 50 } })
    const { item } = await (await request('/api/requests/draft/items', 'POST', { teaId: tea.id, grams: 20, pickup: true, address: '' }, user.accessToken)).json()
    await request('/api/requests/' + item.id + '/submit', 'POST', {}, user.accessToken)
    const task = await db.taskOutbox.findFirstOrThrow({ where: { type: 'requests:telegram' } })
    const env = loadEnv({ DATABASE_URL: databaseUrl, JWT_SECRET: 'integration-secret-with-at-least-thirty-two-characters', TELEGRAM_BOT_TOKEN: 'test-token', TELEGRAM_CHAT_ID: '-100123', PRIVATE_STORAGE_LOCAL_ROOT: root })
    const delivery = { fails: true, calls: 0 }
    const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: async (incoming) => {
      const body = await incoming.json()
      expect(body.chat_id).toBe('-100123')
      expect(body.text).toContain(item.id)
      expect(body.text).toContain('20 г')
      delivery.calls += 1
      return Response.json({ ok: !delivery.fails }, { status: delivery.fails ? 503 : 200 })
    } })
    try {
      const send = (_url: string, options: RequestInit) => fetch(server.url, options)
      await expect(deliverTelegramNotification(task.payload, { env, prisma: db }, new AbortController().signal, send)).rejects.toThrow('HTTP 503')
      expect((await db.customerRequest.findUniqueOrThrow({ where: { id: item.id } })).notificationState).toBe('pending')
      delivery.fails = false
      await deliverTelegramNotification(task.payload, { env, prisma: db }, new AbortController().signal, send)
      expect(delivery.calls).toBe(2)
      expect((await db.customerRequest.findUniqueOrThrow({ where: { id: item.id } })).notificationState).toBe('sent')
      expect((await db.catalogItem.findUniqueOrThrow({ where: { id: tea.id } })).quantityGrams).toBe(30)
    } finally { await server.stop(true) }
  })
})

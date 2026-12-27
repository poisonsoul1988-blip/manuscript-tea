import { afterAll, beforeEach, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { catalogResponseSchema, cookieAuthResponseSchema } from '@manuscript/contracts'
import { createApp } from '../../app'
import { createPrisma } from '../../db'
import { loadEnv } from '../../env'
import { bootstrapAdmin } from '../users/infrastructure/admin-bootstrap'
import { pngFixture } from '../../storage/storage-contract'

const databaseUrl = process.env.TEST_DATABASE_URL
if (!databaseUrl) throw new Error('Run through test:backend:integration with a real PostgreSQL database')
const root = await mkdtemp(join(tmpdir(), 'manuscript-catalog-'))
const db = createPrisma(databaseUrl)
const env = loadEnv({ DATABASE_URL: databaseUrl, JWT_SECRET: 'integration-secret-with-at-least-thirty-two-characters', AUTH_RATE_LIMIT_MAX: '1000', PRIVATE_STORAGE_LOCAL_ROOT: root })
const app = createApp({ env, prisma: db })
const password = 'TestPassword42!'

async function request(path: string, method = 'GET', body?: unknown, token?: string, cookie?: string) {
  return app.request(path, { method, headers: { ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) })
}
async function account(nickname: string, role: 'user' | 'support' | 'master' = 'user', email = nickname + '@example.com') {
  const response = await request('/api/auth/register', 'POST', { nickname, email, password })
  expect(response.status).toBe(201)
  const session = cookieAuthResponseSchema.parse(await response.json())
  if (role === 'user') return { ...session, cookie: response.headers.get('set-cookie')!.split(';')[0] }
  await db.user.update({ where: { id: session.user.id }, data: { role } })
  const login = await request('/api/auth/admin/login', 'POST', { nickname, password })
  expect(login.status).toBe(200)
  return { ...cookieAuthResponseSchema.parse(await login.json()), cookie: login.headers.get('set-cookie')!.split(';')[0] }
}
function tea(published = true) {
  return { kind: 'tea', name: 'Тестовый чай', description: 'Карточка для интеграционной проверки', photoId: null, published, pricePerGram: '0.125', quantityGrams: 250, pricePerHour: null, pricePerDay: null, participationPrice: null, localStart: null, capacity: null }
}

describe('first version with real PostgreSQL', () => {
  beforeEach(async () => { await db.catalogItem.deleteMany(); await db.catalogPhoto.deleteMany(); await db.taskOutbox.deleteMany(); await db.user.deleteMany() })
  afterAll(async () => { await db.$disconnect(); await rm(root, { recursive: true, force: true }) })

  test('registration creates a client and a cookie session; role injection cannot grant master access', async () => {
    const response = await request('/api/auth/register', 'POST', { nickname: 'Reader', email: 'READER@example.com', password, role: 'master' })
    expect(response.status).toBe(201)
    const session = cookieAuthResponseSchema.parse(await response.json())
    expect(session.user.role).toBe('user')
    expect(session.user.email).toBe('reader@example.com')
    expect(response.headers.get('set-cookie')).toContain('HttpOnly')
    expect((await request('/api/auth/me', 'GET', undefined, session.accessToken)).status).toBe(200)
    expect((await request('/api/admin/users', 'GET', undefined, session.accessToken)).status).toBe(401)
  })
  test('nicknames are case-sensitive, Latin-only and unique; email is unique across case', async () => {
    await account('Tea')
    await account('tea', 'user', 'lower@example.com')
    expect((await request('/api/auth/register', 'POST', { nickname: 'Tea', email: 'other@example.com', password })).status).toBe(409)
    expect((await request('/api/auth/register', 'POST', { nickname: 'Other', email: 'TEA@example.com', password })).status).toBe(409)
    expect((await request('/api/auth/register', 'POST', { nickname: 'Чай', email: 'russian@example.com', password })).status).toBe(400)
    expect((await request('/api/auth/login', 'POST', { nickname: 'TEA', password })).status).toBe(401)
    expect((await request('/api/auth/login', 'POST', { nickname: 'Tea', password })).status).toBe(200)
  })
  test('weak passwords are refused', async () => {
    expect((await request('/api/auth/register', 'POST', { nickname: 'Reader', email: 'reader@example.com', password: 'password123' })).status).toBe(400)
    expect(await db.user.count()).toBe(0)
  })
  test('drafts may omit prices and published events may have an unspecified participation price', async () => {
    const admin = await account('Master', 'master')
    expect((await request('/api/admin/catalog', 'POST', { ...tea(false), pricePerGram: null, quantityGrams: null }, admin.accessToken)).status).toBe(201)
    expect((await request('/api/admin/catalog', 'POST', { ...tea(true), pricePerGram: null }, admin.accessToken)).status).toBe(400)
    const event = { ...tea(), kind: 'event', pricePerGram: null, quantityGrams: null, participationPrice: null, localStart: '2035-01-20T18:00', capacity: 6 }
    const response = await request('/api/admin/catalog', 'POST', event, admin.accessToken)
    expect(response.status).toBe(201)
    expect(catalogResponseSchema.parse(await response.json()).item.participationPrice).toBeNull()
  })
  test('refresh rotates the browser credential and logout revokes the access session', async () => {
    const user = await account('Reader')
    const refresh = await request('/api/auth/refresh', 'POST', {}, undefined, user.cookie)
    expect(refresh.status).toBe(200)
    const rotatedCookie = refresh.headers.get('set-cookie')!.split(';')[0]
    expect(rotatedCookie).not.toBe(user.cookie)
    expect((await request('/api/auth/logout', 'POST', {}, undefined, rotatedCookie)).status).toBe(204)
    expect((await request('/api/auth/me', 'GET', undefined, user.accessToken)).status).toBe(401)
  })
  test('password change requires the old password and revokes existing sessions', async () => {
    const user = await account('Reader')
    expect((await request('/api/auth/password', 'POST', { currentPassword: 'wrong', password: 'NextPassword42!' }, user.accessToken)).status).toBe(401)
    expect((await request('/api/auth/password', 'POST', { currentPassword: password, password: 'NextPassword42!' }, user.accessToken)).status).toBe(200)
    expect((await request('/api/auth/me', 'GET', undefined, user.accessToken)).status).toBe(401)
    expect((await request('/api/auth/login', 'POST', { nickname: 'Reader', password: 'NextPassword42!' })).status).toBe(200)
  })
  test('support manages clients and support but cannot change a master or grant master rights', async () => {
    const master = await account('Master', 'master'); const support = await account('Support', 'support')
    const input = { nickname: 'NewSupport', email: 'new@example.com', telegram: '', role: 'support', password }
    expect((await request('/api/admin/users', 'POST', input, support.accessToken)).status).toBe(201)
    expect((await request('/api/admin/users', 'POST', { ...input, nickname: 'NewMaster', email: 'master2@example.com', role: 'master' }, support.accessToken)).status).toBe(403)
    expect((await request('/api/admin/users/' + master.user.id, 'PUT', { nickname: 'Changed', email: master.user.email, role: 'user' }, support.accessToken)).status).toBe(403)
    expect((await request('/api/admin/users/' + master.user.id + '/password', 'POST', { password }, support.accessToken)).status).toBe(403)
    expect((await request('/api/admin/users/' + support.user.id, 'PUT', { nickname: 'Support', email: support.user.email, role: 'master' }, support.accessToken)).status).toBe(403)
    const lastMaster = await request('/api/admin/users/' + master.user.id, 'PUT', { nickname: 'Master', email: master.user.email, role: 'user' }, master.accessToken)
    expect(lastMaster.status).toBe(409)
    expect((await lastMaster.json()).error.code).toBe('LAST_MASTER_REQUIRED')
  })
  test('drafts stay private and favorites belong only to their owner', async () => {
    const admin = await account('Master', 'master'); const reader = await account('Reader'); const other = await account('Other')
    const created = await request('/api/admin/catalog', 'POST', tea(false), admin.accessToken)
    expect(created.status).toBe(201)
    const { item } = catalogResponseSchema.parse(await created.json())
    expect((await request('/api/catalog/' + item.id)).status).toBe(404)
    expect((await request('/api/favorites/' + item.id, 'PUT', undefined, reader.accessToken)).status).toBe(404)
    expect((await request('/api/admin/catalog/' + item.id, 'PUT', tea(true), admin.accessToken)).status).toBe(200)
    expect((await request('/api/favorites/' + item.id, 'PUT', undefined, reader.accessToken)).status).toBe(200)
    expect((await (await request('/api/favorites', 'GET', undefined, other.accessToken)).json()).items).toHaveLength(0)
    expect((await (await request('/api/favorites', 'GET', undefined, reader.accessToken)).json()).items).toHaveLength(1)
  })
  test('editing account identity revokes old sessions and cross-demotion leaves an active master', async () => {
    const first = await account('MasterOne', 'master'); const second = await account('MasterTwo', 'master'); const reader = await account('Reader')
    const edited = await request('/api/admin/users/' + reader.user.id, 'PUT', { nickname: 'NewReader', email: 'newreader@example.com', role: 'user' }, first.accessToken)
    expect(edited.status).toBe(200)
    expect((await request('/api/auth/me', 'GET', undefined, reader.accessToken)).status).toBe(401)
    expect((await request('/api/auth/login', 'POST', { nickname: 'NewReader', password })).status).toBe(200)
    const results = await Promise.all([
      request('/api/admin/users/' + second.user.id, 'PUT', { nickname: 'MasterTwo', email: second.user.email, role: 'user' }, first.accessToken),
      request('/api/admin/users/' + first.user.id, 'PUT', { nickname: 'MasterOne', email: first.user.email, role: 'user' }, second.accessToken),
    ])
    expect(results.filter((response) => response.status === 200)).toHaveLength(1)
    expect(await db.user.count({ where: { role: 'master' } })).toBe(1)
  })
  test('event time is converted from Berlin and invalid DST input is refused', async () => {
    const admin = await account('Master', 'master')
    const event = { ...tea(), kind: 'event', pricePerGram: null, quantityGrams: null, participationPrice: '15', capacity: 12, localStart: '2035-01-20T18:00' }
    const response = await request('/api/admin/catalog', 'POST', event, admin.accessToken)
    expect(response.status).toBe(201)
    const { item } = catalogResponseSchema.parse(await response.json())
    expect(item.startsAt).toBe('2035-01-20T17:00:00.000Z')
    expect(item.localStart).toBe('2035-01-20T18:00')
    const invalidTime = await request('/api/admin/catalog', 'POST', { ...event, localStart: '2027-03-28T02:30' }, admin.accessToken)
    expect(invalidTime.status).toBe(400)
    expect((await invalidTime.json()).error.code).toBe('INVALID_EVENT_TIME')
  })
  test('both Swagger viewers and specifications are public while API operations require credentials', async () => {
    expect((await request('/docs/client')).status).toBe(200)
    expect((await request('/docs/admin')).status).toBe(200)
    const clientResponse = await request('/openapi/client.json')
    expect(clientResponse.status).toBe(200)
    const client = await clientResponse.json()
    expect(Object.keys(client.paths).some((path) => path.startsWith('/api/admin'))).toBe(false)
    expect(client.components.securitySchemes.BearerAuth.type).toBe('http')
    expect(client.components.securitySchemes.BearerAuth.scheme).toBe('bearer')
    const adminResponse = await request('/openapi/admin.json')
    expect(adminResponse.status).toBe(200)
    const full = await adminResponse.json()
    expect(full.paths['/api/admin/users']).toBeDefined()
    expect(full.paths['/api/admin/users'].get.security).toEqual([{ BearerAuth: [] }])
    expect(full.paths['/api/auth/token/register']).toBeUndefined()
    expect(full.paths['/api/auth/password-reset/request']).toBeUndefined()
    expect((await request('/api/admin/users')).status).toBe(401)
    expect((await request('/api/auth/me')).status).toBe(401)
  })
  test('only administrators upload real photos and draft photographs stay private', async () => {
    const admin = await account('Master', 'master'); const reader = await account('Reader')
    const upload = () => { const body = new FormData(); body.set('file', new File([pngFixture], 'tea.png', { type: 'image/png' })); return body }
    expect((await request('/api/admin/photos', 'POST', upload(), reader.accessToken)).status).toBe(401)
    const response = await request('/api/admin/photos', 'POST', upload(), admin.accessToken)
    expect(response.status).toBe(201)
    const photo = await response.json()
    const saved = await request('/api/admin/catalog', 'POST', { ...tea(false), photoId: photo.id }, admin.accessToken)
    const { item } = catalogResponseSchema.parse(await saved.json())
    expect((await request('/api/catalog/photos/' + photo.id)).status).toBe(404)
    expect((await request('/api/admin/photos/' + photo.id, 'GET', undefined, admin.accessToken)).status).toBe(200)
    await request('/api/admin/catalog/' + item.id, 'PUT', { ...tea(), photoId: photo.id }, admin.accessToken)
    expect((await request('/api/catalog/photos/' + photo.id)).headers.get('content-type')).toBe('image/webp')
    const invalid = new FormData(); invalid.set('file', new File(['invalid image'], 'bad.png', { type: 'image/png' }))
    expect((await request('/api/admin/photos', 'POST', invalid, admin.accessToken)).status).toBe(400)
  })
  test('initial master setup never resets an existing password', async () => {
    await bootstrapAdmin(db, { email: 'initial@example.com', password })
    const initial = await db.user.findUniqueOrThrow({ where: { email: 'initial@example.com' } })
    await bootstrapAdmin(db, { email: 'initial@example.com', password: 'DifferentPassword42!' })
    expect((await db.user.findUniqueOrThrow({ where: { id: initial.id } })).passwordHash).toBe(initial.passwordHash)
    expect(initial.nickname).toBe('master')
  })
})

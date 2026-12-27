import { afterAll, beforeEach, describe, expect, test } from 'bun:test'
import { cookieAuthResponseSchema } from '@manuscript/contracts'
import { createApp } from '../../app'
import { createPrisma } from '../../db'
import { loadEnv } from '../../env'

const databaseUrl = process.env.TEST_DATABASE_URL
if (!databaseUrl) throw new Error('Use test:backend:integration')
const db = createPrisma(databaseUrl)
const env = loadEnv({ DATABASE_URL: databaseUrl, JWT_SECRET: 'browser-session-integration-secret-with-thirty-two-characters', AUTH_RATE_LIMIT_MAX: '1000' })
const app = createApp({ env, prisma: db })
const password = 'BrowserSession42!'
const credentials = { nickname: 'Reader', email: 'reader@example.com', password }
async function post(path: string, body: unknown, cookie?: string) {
  return app.request('/api/auth/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) })
}
function cookie(response: Response) { return response.headers.get('set-cookie')!.split(';')[0] }

describe('browser session authority', () => {
  beforeEach(async () => { await db.taskOutbox.deleteMany(); await db.user.deleteMany() })
  afterAll(() => db.$disconnect())
  test('concurrent refreshes converge on the same successor credential', async () => {
    const registration = await post('register', credentials)
    const responses = await Promise.all([post('refresh', {}, cookie(registration)), post('refresh', {}, cookie(registration)), post('refresh', {}, cookie(registration))])
    expect(responses.map((response) => response.status)).toEqual([200, 200, 200])
    expect(new Set(responses.map(cookie)).size).toBe(1)
    expect(await db.authSession.count({ where: { revokedAt: null } })).toBe(1)
  })
  test('reuse after the refresh grace period revokes the whole session', async () => {
    const registration = await post('register', credentials)
    const session = cookieAuthResponseSchema.parse(await registration.json())
    await post('refresh', {}, cookie(registration))
    await db.authSession.updateMany({ data: { refreshRotatedAt: new Date(Date.now() - 60_000) } })
    expect((await post('refresh', {}, cookie(registration))).status).toBe(401)
    expect((await app.request('/api/auth/me', { headers: { Authorization: 'Bearer ' + session.accessToken } })).status).toBe(401)
  })
  test('expired and revoked sessions cannot use existing access credentials', async () => {
    const registration = await post('register', credentials)
    const session = cookieAuthResponseSchema.parse(await registration.json())
    await db.authSession.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } })
    expect((await app.request('/api/auth/me', { headers: { Authorization: 'Bearer ' + session.accessToken } })).status).toBe(401)
  })
  test('concurrent duplicate registrations create only one account', async () => {
    const responses = await Promise.all([post('register', credentials), post('register', credentials)])
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409])
    expect(await db.user.count()).toBe(1)
  })
  test('secure cookie mutations reject an untrusted browser origin', async () => {
    const secureApp = createApp({ env: { ...env, COOKIE_SECURE: true }, prisma: db })
    for (const path of ['register', 'login', 'refresh', 'logout']) {
      expect((await secureApp.request('/api/auth/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://untrusted.example' }, body: JSON.stringify(path === 'register' ? credentials : path === 'login' ? { nickname: credentials.nickname, password } : {}) })).status).toBe(403)
    }
    expect(await db.authSession.count()).toBe(0)
  })
  test('excluded native-token and recovery endpoints are unavailable', async () => {
    for (const path of ['token/register', 'token/login', 'token/refresh', 'password-reset/request', 'password-reset/confirm']) {
      expect((await post(path, credentials)).status).toBe(404)
    }
  })
  test('administrative login uses an independent cookie and cannot restore a client session', async () => {
    const registration = await post('register', credentials)
    const client = cookieAuthResponseSchema.parse(await registration.json())
    const administrator = await post('register', { ...credentials, nickname: 'Master', email: 'master@example.com' })
    const master = cookieAuthResponseSchema.parse(await administrator.json())
    await db.user.update({ where: { id: master.user.id }, data: { role: 'master' } })
    expect((await post('login', { nickname: 'Master', password })).status).toBe(403)
    expect((await post('refresh', {}, cookie(administrator))).status).toBe(401)
    const login = await post('admin/login', { nickname: 'Master', password }, cookie(registration))
    expect(login.status).toBe(200)
    const admin = cookieAuthResponseSchema.parse(await login.json())
    expect(cookie(login)).toStartWith('manuscript_tea_admin_refresh=')
    expect(login.headers.get('set-cookie')).toContain('Path=/api/auth/admin')
    expect((await post('refresh', {}, cookie(login))).status).toBe(401)
    expect((await post('admin/refresh', {}, cookie(registration))).status).toBe(401)
    expect((await app.request('/api/auth/me', { headers: { Authorization: 'Bearer ' + admin.accessToken } })).status).toBe(401)
    expect((await app.request('/api/auth/admin/me', { headers: { Authorization: 'Bearer ' + client.accessToken } })).status).toBe(401)
    expect((await app.request('/api/admin/users', { headers: { Authorization: 'Bearer ' + client.accessToken } })).status).toBe(401)
    expect((await app.request('/api/admin/users', { headers: { Authorization: 'Bearer ' + admin.accessToken } })).status).toBe(200)
    expect((await post('admin/logout', {}, cookie(login))).status).toBe(204)
    expect((await post('refresh', {}, cookie(registration))).status).toBe(200)
    expect((await post('admin/refresh', {}, cookie(login))).status).toBe(401)
  })
  test('clients can read documentation but cannot create administrative sessions', async () => {
    const registration = await post('register', credentials)
    const client = cookieAuthResponseSchema.parse(await registration.json())
    const login = await post('admin/login', { nickname: credentials.nickname, password })
    expect(login.status).toBe(403)
    expect(login.headers.get('set-cookie')).toBeNull()
    expect(await db.authSession.count()).toBe(1)
    for (const path of ['/openapi/client.json', '/openapi/admin.json']) {
      expect((await app.request(path)).status).toBe(200)
      expect((await app.request(path, { headers: { Authorization: 'Bearer ' + client.accessToken } })).status).toBe(200)
    }
  })
  test('nicknames accept punctuation and remain case-sensitive and unique', async () => {
    const input = { ...credentials, nickname: 'Tea.master-1_!' }
    expect((await post('register', input)).status).toBe(201)
    expect((await post('login', { nickname: input.nickname, password })).status).toBe(200)
    expect((await post('login', { nickname: input.nickname.toLowerCase(), password })).status).toBe(401)
    expect((await post('register', { ...input, email: 'duplicate@example.com' })).status).toBe(409)
    expect((await post('register', { ...input, nickname: 'Tea master', email: 'space@example.com' })).status).toBe(400)
  })
  test('missing login credentials have actionable field validation messages', async () => {
    const response = await post('login', { nickname: '', password: '' })
    expect(response.status).toBe(400)
    const body = await response.json()
    expect(body.error.details.find((issue: { path: string[] }) => issue.path[0] === 'nickname').message).toBe('Введите никнейм')
    expect(body.error.details.find((issue: { path: string[] }) => issue.path[0] === 'password').message).toBe('Введите пароль')
  })
})

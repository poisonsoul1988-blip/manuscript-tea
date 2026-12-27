import { test, expect } from '@playwright/test'
import { catalogResponseSchema, cookieAuthResponseSchema, requestListSchema, requestResponseSchema } from '@manuscript/contracts'
import { e2eAdminPassword } from '../env'

test('client adds tea in the catalog dialog, sends the order and cancels it through the account', async ({ page, context }) => {
  const request = context.request
  const backend = process.env.E2E_BACKEND_URL!
  const admin = cookieAuthResponseSchema.parse(await (await request.post(backend + '/api/auth/admin/login', { data: { nickname: 'master', password: e2eAdminPassword } })).json())
  const created = await request.post(backend + '/api/admin/catalog', { headers: { Authorization: 'Bearer ' + admin.accessToken }, data: { kind: 'tea', name: 'Чай заказа ' + Date.now(), description: 'Проверка оформления.', photoId: null, published: true, pricePerGram: '0.5', quantityGrams: 100, pricePerHour: null, pricePerDay: null, participationPrice: null, localStart: null, capacity: null } })
  expect(created.status()).toBe(201)
  const { item: tea } = catalogResponseSchema.parse(await created.json())
  const nickname = 'Order' + Date.now().toString().slice(-9)
  const registered = await request.post(backend + '/api/auth/register', { data: { nickname, email: nickname + '@example.com', password: 'ClientTest42!' } })
  expect(registered.status()).toBe(201)
  const client = cookieAuthResponseSchema.parse(await registered.json())
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto(process.env.E2E_PUBLIC_URL! + '/collection')
  await page.getByTestId('catalog-tea-' + tea.id + '-action').click()
  const form = page.frameLocator('[data-testid="catalog-request-frame"]')
  await form.getByTestId('request-quantity').fill('20')
  await form.getByTestId('delivery-pickup').check()
  await expect(form.getByTestId('delivery-address')).toBeDisabled()
  const saved = page.waitForResponse((response) => response.url().endsWith('/api/requests/draft/items') && response.request().method() === 'POST')
  await form.getByTestId('request-save').click()
  const order = requestResponseSchema.parse(await (await saved).json()).item
  await expect(page.getByTestId('catalog-request-frame')).toBeHidden()
  await page.goto(process.env.E2E_PUBLIC_URL! + '/app/account/orders')
  const headers = { Authorization: 'Bearer ' + client.accessToken }
  const before = requestListSchema.parse(await (await request.get(backend + '/api/requests?kind=tea', { headers })).json()).items.find((item) => item.id === order.id)
  expect(before?.status).toBe('draft')
  await page.getByTestId('request-submit-' + order.id).click()
  await page.getByTestId('request-cancel-action').click()
  const after = requestListSchema.parse(await (await request.get(backend + '/api/requests?kind=tea', { headers })).json()).items.find((item) => item.id === order.id)
  expect(after).toEqual(before)
  expect(catalogResponseSchema.parse(await (await request.get(backend + '/api/catalog/' + tea.id)).json()).item.quantityGrams).toBe(100)
  await page.reload()
  await expect(page.getByTestId('request-edit-' + order.id)).toBeVisible()
  await page.getByTestId('request-submit-' + order.id).click()
  await page.getByTestId('request-confirm-action').click()
  const submitted = await request.get(backend + '/api/catalog/' + tea.id)
  await expect.poll(async () => catalogResponseSchema.parse(await (await request.get(backend + '/api/catalog/' + tea.id)).json()).item.quantityGrams).toBe(80)
  expect(submitted.ok()).toBe(true)
  await page.getByTestId('request-cancel-' + order.id).click()
  await page.getByTestId('request-confirm-action').click()
  await expect.poll(async () => catalogResponseSchema.parse(await (await request.get(backend + '/api/catalog/' + tea.id)).json()).item.quantityGrams).toBe(100)
  await page.reload()
  await expect(page.getByTestId('request-cancel-' + order.id)).toHaveCount(0)
})

test('client selects an event participant count and a single-day space booking through catalog dialogs', async ({ page, context }) => {
  const request = context.request
  const backend = process.env.E2E_BACKEND_URL!
  const admin = cookieAuthResponseSchema.parse(await (await request.post(backend + '/api/auth/admin/login', { data: { nickname: 'master', password: e2eAdminPassword } })).json())
  const base = { name: 'Бронь ' + Date.now(), description: 'Проверка брони.', photoId: null, published: true, pricePerGram: null, quantityGrams: null, pricePerHour: null, pricePerDay: null, participationPrice: null, localStart: null, capacity: null }
  const headers = { Authorization: 'Bearer ' + admin.accessToken }
  const event = catalogResponseSchema.parse(await (await request.post(backend + '/api/admin/catalog', { headers, data: { ...base, kind: 'event', localStart: '2035-06-15T18:00', capacity: 5, participationPrice: '15' } })).json()).item
  const space = catalogResponseSchema.parse(await (await request.post(backend + '/api/admin/catalog', { headers, data: { ...base, kind: 'space', pricePerHour: '20', pricePerDay: '150' } })).json()).item
  const nickname = 'Book' + Date.now().toString().slice(-9)
  expect((await request.post(backend + '/api/auth/register', { data: { nickname, email: nickname + '@example.com', password: 'ClientTest42!' } })).status()).toBe(201)
  await page.goto(process.env.E2E_PUBLIC_URL! + '/events')
  await page.getByTestId('catalog-event-' + event.id + '-action').click()
  const form = page.frameLocator('[data-testid="catalog-request-frame"]')
  await form.getByTestId('request-quantity').fill('2')
  const attendanceSaved = page.waitForResponse((response) => response.url().endsWith('/api/requests/attendance') && response.request().method() === 'POST')
  await form.getByTestId('request-save').click()
  expect((await attendanceSaved).status()).toBe(201)
  await expect(page.getByTestId('catalog-request-frame')).toBeHidden()
  await page.goto(process.env.E2E_PUBLIC_URL! + '/spaces')
  await page.getByTestId('catalog-space-' + space.id + '-action').click()
  const day = new Date()
  day.setDate(day.getDate() + 1)
  const sameMonth = day.getMonth() === new Date().getMonth()
  if (!sameMonth) await form.getByRole('button', { name: /следующ/i }).click()
  await form.getByTestId('ui-calendar').locator('[data-day="' + day.toLocaleDateString('ru') + '"]').click()
  await form.getByTestId('booking-start').selectOption('12')
  await form.getByTestId('booking-end').selectOption('14')
  const bookingSaved = page.waitForResponse((response) => response.url().endsWith('/api/requests/bookings') && response.request().method() === 'POST')
  await form.getByTestId('request-save').click()
  expect((await bookingSaved).status()).toBe(201)
  await expect(page.getByTestId('catalog-request-frame')).toBeHidden()
  await page.goto(process.env.E2E_PUBLIC_URL! + '/app/account/bookings')
  const list = await request.get(backend + '/api/requests?kind=space', { headers: { Authorization: 'Bearer ' + cookieAuthResponseSchema.parse(await (await request.post(backend + '/api/auth/login', { data: { nickname, password: 'ClientTest42!' } })).json()).accessToken } })
  expect(list.ok()).toBe(true)
  await expect(page.getByTestId('requests-space')).toBeVisible()
})

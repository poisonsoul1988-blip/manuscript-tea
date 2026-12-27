import { Temporal } from '@js-temporal/polyfill'
import type { AttendanceInput, BookingInput, CustomerRequest, DraftItemInput, OrderInput, RequestQuery } from '@manuscript/contracts'
import type { DbClient } from '../../db'
import { Prisma } from '../../generated/prisma/client'
import { AppError } from '../../http/errors'
import { enqueueTask } from '../../outbox'

const include = { lines: true, user: { select: { id: true, nickname: true, email: true, telegram: true } } } as const
type RequestRecord = Prisma.CustomerRequestGetPayload<{ include: typeof include }>
type Transaction = Prisma.TransactionClient
const active = ['processing', 'confirmed'] as const

export class RequestService {
  constructor(private readonly db: DbClient) {}

  async list(query: RequestQuery, userId?: string) {
    const items = await this.db.customerRequest.findMany({ where: {
      kind: query.kind, ...(userId ? { userId } : { status: { not: 'draft' } }),
      ...(query.space ? { name: { contains: query.space, mode: 'insensitive' } } : {}),
      ...(query.from || query.to ? { startsAt: { ...(query.from ? { gte: filterInstant(query.from) } : {}), ...(query.to ? { lte: filterInstant(query.to) } : {}) } } : {}),
    }, include, orderBy: { createdAt: 'desc' } })
    return { items: items.map(projectRequest) }
  }

  async addTea(userId: string, input: DraftItemInput) {
    return this.db.$transaction(async (tx) => {
      await acquireRequestMutationLock(tx)
      const current = await tx.customerRequest.findFirst({ where: { userId, kind: 'tea', status: 'draft' }, include })
      const previous = current?.lines.find((line) => line.teaId === input.teaId)
      const lines = [...(current?.lines.filter((line) => line.teaId !== input.teaId).map((line) => ({ teaId: line.teaId, grams: line.grams })) ?? []), { teaId: input.teaId, grams: input.grams + (previous?.grams ?? 0) }]
      if (lines.length > 100) throw new AppError(400, 'BAD_REQUEST', 'Слишком много позиций')
      const priced = await priceLines(tx, lines)
      assertQuote(priced.find((line) => line.teaId === input.teaId)!.unitPrice, input.quotedPrice)
      const data = { pickup: input.pickup, address: input.pickup ? '' : input.address, total: totalLines(priced) }
      const order = current
        ? await tx.customerRequest.update({ where: { id: current.id }, data: { ...data, lines: { deleteMany: {}, create: priced } }, include })
        : await tx.customerRequest.create({ data: { ...data, userId, kind: 'tea', status: 'draft', lines: { create: priced } }, include })
      return { item: projectRequest(order) }
    })
  }

  async editOrder(id: string, input: OrderInput, userId?: string) {
    return this.db.$transaction(async (tx) => {
      await acquireRequestMutationLock(tx)
      const order = await ownedRequest(tx, id, userId)
      if (order.kind !== 'tea' || (userId ? order.status !== 'draft' : !['draft', 'processing'].includes(order.status))) throw stateError()
      if (order.status === 'processing') await restoreTea(tx, order)
      const lines = await priceLines(tx, input.lines, order)
      if (order.status === 'processing') await reserveTea(tx, lines)
      const updated = await tx.customerRequest.update({ where: { id }, data: { pickup: input.pickup, address: input.pickup ? '' : input.address, total: totalLines(lines), lines: { deleteMany: {}, create: lines } }, include })
      return { item: projectRequest(order.status === 'processing' ? await notify(tx, updated, 'Заказ изменён') : updated) }
    })
  }

  async submit(id: string, userId: string) {
    return this.db.$transaction(async (tx) => {
      await acquireRequestMutationLock(tx)
      const order = await ownedRequest(tx, id, userId)
      if (order.kind !== 'tea') throw stateError()
      if (order.status === 'processing') return { item: projectRequest(order) }
      if (order.status !== 'draft' || !order.lines.length) throw stateError()
      const lines = await priceLines(tx, order.lines, order)
      if (!totalLines(lines).equals(order.total)) throw new AppError(409, 'PRICE_CHANGED', 'Цена изменилась. Сохраните заказ заново')
      await reserveTea(tx, lines)
      const updated = await tx.customerRequest.update({ where: { id }, data: { status: 'processing', lines: { deleteMany: {}, create: lines } }, include })
      return { item: projectRequest(await notify(tx, updated, 'Новый заказ')) }
    })
  }

  async removeDraft(id: string, userId: string) {
    return this.db.$transaction(async (tx) => {
      await acquireRequestMutationLock(tx)
      const order = await ownedRequest(tx, id, userId)
      if (order.status !== 'draft') throw stateError()
      await tx.customerRequest.delete({ where: { id } })
      return { success: true as const }
    })
  }

  async book(userId: string, input: BookingInput) {
    return this.db.$transaction(async (tx) => {
      await acquireRequestMutationLock(tx)
      const existing = await tx.customerRequest.findUnique({ where: { submissionId: input.id }, include })
      if (existing) {
        if (existing.userId !== userId || existing.kind !== 'space' || existing.itemId !== input.itemId) throw stateError()
        return { item: projectRequest(existing) }
      }
      const space = await tx.catalogItem.findFirst({ where: { id: input.itemId, kind: 'space', published: true } })
      if (!space || space.pricePerHour === null || space.pricePerDay === null) throw unavailableError()
      const startsAt = berlinDate(input.date, input.allDay ? 10 : input.startHour)
      const endsAt = berlinDate(input.date, input.allDay ? 22 : input.endHour)
      if (startsAt <= new Date()) throw new AppError(400, 'BAD_REQUEST', 'Выберите будущее время')
      const occupied = await tx.customerRequest.count({ where: { itemId: space.id, status: { in: [...active] }, startsAt: { lt: endsAt }, endsAt: { gt: startsAt } } })
      if (occupied) throw unavailableError()
      const price = input.allDay ? space.pricePerDay : space.pricePerHour
      assertQuote(price, input.quotedPrice)
      const item = await tx.customerRequest.create({ data: { submissionId: input.id, userId, kind: 'space', itemId: space.id, name: space.name, startsAt, endsAt, allDay: input.allDay, unitPrice: price, total: input.allDay ? price : price.mul(input.endHour - input.startHour) }, include })
      return { item: projectRequest(await notify(tx, item, 'Новая бронь пространства')) }
    })
  }

  async attend(userId: string, input: AttendanceInput) {
    return this.db.$transaction(async (tx) => {
      await acquireRequestMutationLock(tx)
      const existing = await tx.customerRequest.findUnique({ where: { submissionId: input.id }, include })
      if (existing) {
        if (existing.userId !== userId || existing.kind !== 'event' || existing.itemId !== input.itemId) throw stateError()
        return { item: projectRequest(existing) }
      }
      const event = await tx.catalogItem.findFirst({ where: { id: input.itemId, kind: 'event', published: true, startsAt: { gt: new Date() } } })
      if (!event || event.participationPrice === null || event.capacity === null) throw unavailableError()
      assertQuote(event.participationPrice, input.quotedPrice)
      await checkPlaces(tx, event.id, event.capacity, input.participants)
      const item = await tx.customerRequest.create({ data: { submissionId: input.id, userId, kind: 'event', itemId: event.id, name: event.name, startsAt: event.startsAt, participants: input.participants, unitPrice: event.participationPrice, total: event.participationPrice.mul(input.participants) }, include })
      return { item: projectRequest(await notify(tx, item, 'Новая запись на мероприятие')) }
    })
  }

  async changeParticipants(id: string, participants: number) {
    return this.db.$transaction(async (tx) => {
      await acquireRequestMutationLock(tx)
      const current = await ownedRequest(tx, id)
      if (current.kind !== 'event' || !active.some((status) => status === current.status) || !current.itemId || !current.unitPrice) throw stateError()
      const event = await tx.catalogItem.findUniqueOrThrow({ where: { id: current.itemId } })
      if (event.capacity === null) throw unavailableError()
      await checkPlaces(tx, event.id, event.capacity, participants, id)
      const updated = await tx.customerRequest.update({ where: { id }, data: { participants, total: current.unitPrice.mul(participants) }, include })
      return { item: projectRequest(await notify(tx, updated, 'Количество участников изменено')) }
    })
  }

  async status(id: string, status: 'confirmed' | 'completed' | 'cancelled', userId?: string) {
    return this.db.$transaction(async (tx) => {
      await acquireRequestMutationLock(tx)
      const current = await ownedRequest(tx, id, userId)
      if (current.status === status) return { item: projectRequest(current) }
      if (userId && (status !== 'cancelled' || current.status !== 'processing')) throw stateError()
      if (status === 'cancelled' ? !active.some((value) => value === current.status) : current.status !== 'processing') throw stateError()
      if (status !== 'cancelled' && (current.kind === 'tea' ? status !== 'completed' : status !== 'confirmed')) throw stateError()
      if (status === 'cancelled' && current.kind === 'tea') await restoreTea(tx, current)
      const updated = await tx.customerRequest.update({ where: { id }, data: { status }, include })
      return { item: projectRequest(await notify(tx, updated, status === 'cancelled' ? 'Заявка отменена' : 'Заявка обработана')) }
    })
  }

  async availability(itemId: string, date: string) {
    const space = await this.db.catalogItem.findFirst({ where: { id: itemId, kind: 'space', published: true } })
    if (!space) throw new AppError(404, 'NOT_FOUND', 'Пространство не найдено')
    const first = Temporal.PlainDate.from(date).with({ day: 1 })
    const rows = await this.db.customerRequest.findMany({ where: { itemId, status: { in: [...active] }, startsAt: { lt: berlinDate(first.add({ months: 1 }).toString(), 10) }, endsAt: { gt: berlinDate(first.toString(), 10) } }, select: { startsAt: true, endsAt: true }, orderBy: { startsAt: 'asc' } })
    return { occupied: rows.map((row) => ({ startsAt: row.startsAt!.toISOString(), endsAt: row.endsAt!.toISOString() })), opensAt: 10 as const, closesAt: 22 as const }
  }
}

export function acquireRequestMutationLock(tx: Pick<Transaction, '$executeRaw'>) {
  return tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('customer-request-resources', 0))`
}

async function ownedRequest(tx: Transaction, id: string, userId?: string) {
  const item = await tx.customerRequest.findFirst({ where: { id, ...(userId ? { userId } : {}) }, include })
  if (!item) throw new AppError(404, 'NOT_FOUND', 'Заявка не найдена')
  return item
}

async function priceLines(tx: Transaction, lines: OrderInput['lines'], current?: RequestRecord) {
  const result = []
  for (const line of lines) {
    const tea = await tx.catalogItem.findFirst({ where: { id: line.teaId, kind: 'tea', published: true } })
    if (!tea || tea.pricePerGram === null || tea.quantityGrams === null || tea.quantityGrams < line.grams) throw unavailableError()
    const saved = current?.status === 'processing' ? current.lines.find((old) => old.teaId === line.teaId) : undefined
    result.push({ teaId: tea.id, name: tea.name, grams: line.grams, unitPrice: saved?.unitPrice ?? tea.pricePerGram })
  }
  return result
}

function totalLines(lines: { grams: number; unitPrice: Prisma.Decimal }[]) {
  return lines.reduce((sum, line) => sum.add(line.unitPrice.mul(line.grams)), new Prisma.Decimal(0))
}

async function reserveTea(tx: Transaction, lines: OrderInput['lines']) {
  for (const line of lines) {
    const changed = await tx.catalogItem.updateMany({ where: { id: line.teaId, quantityGrams: { gte: line.grams } }, data: { quantityGrams: { decrement: line.grams } } })
    if (!changed.count) throw unavailableError()
  }
}

async function restoreTea(tx: Transaction, item: RequestRecord) {
  for (const line of item.lines) await tx.catalogItem.update({ where: { id: line.teaId }, data: { quantityGrams: { increment: line.grams } } })
}

async function checkPlaces(tx: Transaction, itemId: string, capacity: number, participants: number, excludeId?: string) {
  const occupied = await tx.customerRequest.aggregate({ where: { itemId, status: { in: [...active] }, ...(excludeId ? { id: { not: excludeId } } : {}) }, _sum: { participants: true } })
  if ((occupied._sum.participants ?? 0) + participants > capacity) throw unavailableError()
}

function berlinDate(date: string, hour: number) {
  return new Date(Number(Temporal.PlainDate.from(date).toPlainDateTime({ hour }).toZonedDateTime('Europe/Berlin').epochMilliseconds))
}

function filterInstant(value: string) {
  try { return value.endsWith('Z') ? new Date(value) : new Date(Number(Temporal.PlainDateTime.from(value).toZonedDateTime('Europe/Berlin', { disambiguation: 'reject' }).epochMilliseconds)) }
  catch { throw new AppError(400, 'INVALID_EVENT_TIME', 'Укажите существующее однозначное время Берлина') }
}

async function notify(tx: Transaction, item: RequestRecord, title: string) {
  const revision = item.revision + 1
  const statusNames = { draft: 'Черновик', processing: 'В обработке', confirmed: 'Подтверждено', completed: 'Обработан', cancelled: 'Отменено' }
  const when = item.startsAt ? new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' }).format(item.startsAt) + (item.endsAt ? ' — ' + new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Berlin', timeStyle: 'short' }).format(item.endsAt) : '') + ' (Берлин)' : ''
  const text = [title, '№ ' + item.id + ' · версия ' + revision, statusNames[item.status], 'Клиент: ' + (item.user.nickname ?? ''), 'Email: ' + item.user.email, ...(item.user.telegram ? ['Telegram: ' + item.user.telegram] : []), ...(item.kind === 'tea' ? [...item.lines.map((line) => line.name + ' — ' + line.grams + ' г'), item.pickup ? 'Самовывоз' : 'Доставка: ' + item.address, ...(item.pickup ? [] : ['Стоимость доставки рассчитает администратор'])] : [item.name, when, ...(item.participants === null ? [] : ['Участников: ' + item.participants])]), 'Сумма: ' + item.total.toString() + ' USD'].join('\n')
  await enqueueTask(tx, { type: 'requests:telegram', dedupeKey: item.id + ':' + revision, payload: { requestId: item.id, revision, text } })
  return tx.customerRequest.update({ where: { id: item.id }, data: { revision, notificationState: 'pending' }, include })
}

function projectRequest(item: RequestRecord): CustomerRequest {
  return { id: item.id, kind: item.kind, status: item.status, createdAt: item.createdAt.toISOString(), user: item.user, itemId: item.itemId, name: item.name, startsAt: item.startsAt?.toISOString() ?? null, endsAt: item.endsAt?.toISOString() ?? null, allDay: item.allDay, participants: item.participants, pickup: item.pickup, address: item.address, unitPrice: item.unitPrice?.toString() ?? null, total: item.total.toString(), notificationState: item.notificationState as CustomerRequest['notificationState'], lines: item.lines.map((line) => ({ teaId: line.teaId, name: line.name, grams: line.grams, unitPrice: line.unitPrice.toString() })) }
}

function stateError() { return new AppError(409, 'REQUEST_STATE', 'Заявка уже обработана или это действие недоступно') }
function assertQuote(price: Prisma.Decimal, quoted?: string) {
  if (quoted !== undefined && !price.equals(quoted)) throw new AppError(409, 'PRICE_CHANGED', 'Цена изменилась. Проверьте новую сумму')
}
function unavailableError() { return new AppError(409, 'RESOURCE_UNAVAILABLE', 'Недостаточно чая или мест, либо время уже занято') }

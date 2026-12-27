import type { CatalogInput, CatalogItem, CatalogKind } from '@manuscript/contracts'
import { Temporal } from '@js-temporal/polyfill'
import { randomUUID } from 'node:crypto'
import type { DbClient } from '../../db'
import type { CatalogItem as CatalogRecord } from '../../generated/prisma/client'
import { AppError } from '../../http/errors'
import type { PrivateStorage } from '../../storage'
import { acquireRequestMutationLock } from '../requests'

export class CatalogService {
  constructor(private readonly db: DbClient, private readonly storage: PrivateStorage) {}

  async list(kind: CatalogKind, admin = false) {
    const items = await this.db.catalogItem.findMany({
      where: { kind, ...(admin ? {} : { published: true, ...(kind === 'event' ? { startsAt: { gte: new Date() } } : {}) }) },
      orderBy: kind === 'event' ? { startsAt: 'asc' } : { createdAt: 'desc' },
    })
    const occupied = kind === 'event' ? await this.db.customerRequest.groupBy({ by: ['itemId'], where: { kind: 'event', status: { in: ['processing', 'confirmed'] }, itemId: { in: items.map((item) => item.id) } }, _sum: { participants: true } }) : []
    return { items: items.map((item) => ({ ...projectItem(item), availablePlaces: item.capacity === null ? null : item.capacity - (occupied.find((row) => row.itemId === item.id)?._sum.participants ?? 0) })) }
  }

  async get(id: string) {
    const item = await this.db.catalogItem.findUnique({ where: { id } })
    if (!item?.published) throw new AppError(404, 'NOT_FOUND', 'Карточка не найдена')
    const occupied = item.kind === 'event' ? await this.db.customerRequest.aggregate({ where: { itemId: id, status: { in: ['processing', 'confirmed'] } }, _sum: { participants: true } }) : null
    return { item: { ...projectItem(item), availablePlaces: item.capacity === null ? null : item.capacity - (occupied?._sum.participants ?? 0) } }
  }

  async save(input: CatalogInput, id?: string) {
    return this.db.$transaction(async (tx) => {
      await acquireRequestMutationLock(tx)
      const current = id ? await tx.catalogItem.findUnique({ where: { id } }) : null
      if (id && !current) throw new AppError(404, 'NOT_FOUND', 'Карточка не найдена')
      if (current && current.kind !== input.kind) throw new AppError(400, 'BAD_REQUEST', 'Нельзя изменить тип карточки')
      if (input.photoId && !await tx.catalogPhoto.findUnique({ where: { id: input.photoId } })) {
        throw new AppError(400, 'BAD_REQUEST', 'Фотография не найдена')
      }
      const { localStart, ...fields } = input
      const data = {
        ...fields,
        startsAt: input.kind === 'event' && localStart ? berlinInstant(localStart) : null,
        pricePerGram: input.kind === 'tea' ? input.pricePerGram : null,
        quantityGrams: input.kind === 'tea' ? input.quantityGrams : null,
        pricePerHour: input.kind === 'space' ? input.pricePerHour : null,
        pricePerDay: input.kind === 'space' ? input.pricePerDay : null,
        participationPrice: input.kind === 'event' ? input.participationPrice : null,
        capacity: input.kind === 'event' ? input.capacity : null,
      }
      if (current) {
        const reservations = await tx.customerRequest.aggregate({ where: { itemId: id, status: { in: ['processing', 'confirmed'] } }, _sum: { participants: true }, _count: true })
        if (current.kind === 'event' && reservations._count && (input.capacity === null || input.capacity < (reservations._sum.participants ?? 0) || data.startsAt?.getTime() !== current.startsAt?.getTime())) throw new AppError(409, 'RESOURCE_UNAVAILABLE', 'Нельзя уменьшить лимит ниже занятого или перенести мероприятие с заявками')
        if (current.kind === 'tea' && input.quantityGrams === null && await tx.orderLine.count({ where: { teaId: id, request: { status: 'processing' } } })) throw new AppError(409, 'RESOURCE_UNAVAILABLE', 'Для чая с заказами нужен известный остаток')
      }
      const item = id ? await tx.catalogItem.update({ where: { id }, data }) : await tx.catalogItem.create({ data })
      return { item: projectItem(item) }
    })
  }

  async favorites(userId: string) {
    const favorites = await this.db.favorite.findMany({ where: { userId, tea: { published: true } }, include: { tea: true }, orderBy: { createdAt: 'desc' } })
    return { items: favorites.map(({ tea }) => projectItem(tea)) }
  }

  async addFavorite(userId: string, teaId: string) {
    const tea = await this.db.catalogItem.findFirst({ where: { id: teaId, kind: 'tea', published: true } })
    if (!tea) throw new AppError(404, 'NOT_FOUND', 'Чай не найден')
    await this.db.favorite.upsert({ where: { userId_teaId: { userId, teaId } }, create: { userId, teaId }, update: {} })
    return { success: true as const }
  }

  async removeFavorite(userId: string, teaId: string) {
    await this.db.favorite.deleteMany({ where: { userId, teaId } })
    return { success: true as const }
  }

  async upload(file: File) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024 || file.size === 0) {
      throw new AppError(400, 'BAD_REQUEST', 'Загрузите JPEG, PNG или WebP до 5 МБ')
    }
    const { default: sharp } = await import('sharp')
    const image = await sharp(await file.arrayBuffer(), { limitInputPixels: 40_000_000 }).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer().catch(() => {
      throw new AppError(400, 'BAD_REQUEST', 'Не удалось прочитать изображение')
    })
    const key = 'catalog/' + randomUUID() + '.webp'
    await this.storage.putObject(key, image, 'image/webp')
    try {
      const photo = await this.db.catalogPhoto.create({ data: { key, byteSize: image.byteLength } })
      return { id: photo.id }
    } catch (error) {
      await this.storage.deleteObject(key)
      throw error
    }
  }

  async photo(id: string, admin: boolean) {
    const photo = await this.db.catalogPhoto.findFirst({ where: { id, ...(admin ? {} : { items: { some: { published: true } } }) } })
    if (!photo) throw new AppError(404, 'NOT_FOUND', 'Фотография не найдена')
    const data = await this.storage.readRange(photo.key, { start: 0, end: photo.byteSize - 1 })
    if (!data) throw new AppError(404, 'NOT_FOUND', 'Фотография не найдена')
    return data
  }
}

function berlinInstant(localStart: string) {
  try {
    return new Date(Number(Temporal.PlainDateTime.from(localStart).toZonedDateTime('Europe/Berlin', { disambiguation: 'reject' }).epochMilliseconds))
  } catch {
    throw new AppError(400, 'INVALID_EVENT_TIME', 'Укажите однозначное существующее время Берлина. Это время может отсутствовать или повторяться при переводе часов')
  }
}

function projectItem(item: CatalogRecord): CatalogItem {
  return {
    id: item.id, kind: item.kind, name: item.name, description: item.description,
    photoId: item.photoId, photoUrl: item.photoId ? '/api/catalog/photos/' + item.photoId : null,
    published: item.published, pricePerGram: item.pricePerGram?.toString() ?? null, quantityGrams: item.quantityGrams,
    pricePerHour: item.pricePerHour?.toString() ?? null, pricePerDay: item.pricePerDay?.toString() ?? null,
    participationPrice: item.participationPrice?.toString() ?? null, capacity: item.capacity,
    startsAt: item.startsAt?.toISOString() ?? null,
    localStart: item.startsAt ? Temporal.Instant.from(item.startsAt.toISOString()).toZonedDateTimeISO('Europe/Berlin').toPlainDateTime().toString({ smallestUnit: 'minute' }) : null,
  }
}

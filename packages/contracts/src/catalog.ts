import { z } from 'zod'
import { emailSchema, nicknameSchema, passwordSchema, telegramSchema, userRoleSchema, userSchema } from './auth'

export const catalogKindSchema = z.enum(['tea', 'space', 'event'])
export const identifierParamsSchema = z.object({ id: z.uuid() })
export const catalogQuerySchema = z.object({ kind: catalogKindSchema })
const priceSchema = z.string().regex(/^(0|[1-9]\d{0,7})(\.\d{1,4})?$/, 'Введите цену от 0 с точностью до 4 знаков')

export const catalogInputSchema = z.object({
  kind: catalogKindSchema,
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(5000),
  photoId: z.uuid().nullable(),
  published: z.boolean(),
  pricePerGram: priceSchema.nullable(),
  quantityGrams: z.number().int().min(0).max(1_000_000_000).nullable(),
  pricePerHour: priceSchema.nullable(),
  pricePerDay: priceSchema.nullable(),
  participationPrice: priceSchema.nullable(),
  localStart: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Укажите дату и время Берлина').nullable(),
  capacity: z.number().int().min(1).max(1_000_000).nullable(),
}).superRefine((item, ctx) => {
  if (!item.published) return
  const required = item.kind === 'tea' ? ['pricePerGram'] as const
    : item.kind === 'space' ? ['pricePerHour', 'pricePerDay'] as const
      : ['localStart', 'capacity'] as const
  for (const field of required) {
    if (item[field] === null) ctx.addIssue({ code: 'custom', path: [field], message: 'Обязательное поле' })
  }
})

export const catalogItemSchema = z.object({
  id: z.uuid(),
  kind: catalogKindSchema,
  name: z.string(),
  description: z.string(),
  photoId: z.uuid().nullable(),
  photoUrl: z.string().nullable(),
  published: z.boolean(),
  pricePerGram: z.string().nullable(),
  quantityGrams: z.number().nullable(),
  pricePerHour: z.string().nullable(),
  pricePerDay: z.string().nullable(),
  participationPrice: z.string().nullable(),
  startsAt: z.iso.datetime().nullable(),
  localStart: z.string().nullable(),
  capacity: z.number().nullable(),
  availablePlaces: z.number().nullable().optional(),
})
export const catalogListSchema = z.object({ items: z.array(catalogItemSchema) })
export const catalogResponseSchema = z.object({ item: catalogItemSchema })
export const successSchema = z.object({ success: z.literal(true) })
export const healthResponseSchema = z.object({ status: z.literal('ok') })
export const photoResponseSchema = z.object({ id: z.uuid() })
export const adminUserInputSchema = z.object({
  nickname: nicknameSchema,
  email: emailSchema,
  telegram: telegramSchema,
  role: userRoleSchema,
})
export const adminUserCreateSchema = adminUserInputSchema.extend({ password: passwordSchema })
export const adminPasswordSchema = z.object({ password: passwordSchema })
export const adminUserListSchema = z.object({ items: z.array(userSchema) })

export type CatalogKind = z.infer<typeof catalogKindSchema>
export type CatalogInput = z.infer<typeof catalogInputSchema>
export type CatalogItem = z.infer<typeof catalogItemSchema>
export type AdminUserInput = z.infer<typeof adminUserInputSchema>
export type AdminUserCreate = z.infer<typeof adminUserCreateSchema>

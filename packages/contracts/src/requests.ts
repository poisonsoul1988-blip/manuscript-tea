import { z } from 'zod'
import { catalogKindSchema } from './catalog'

export const requestStatusSchema = z.enum(['draft', 'processing', 'confirmed', 'completed', 'cancelled'])
const gramsSchema = z.number().int('Введите целое число граммов').positive('Укажите вес больше нуля').max(1_000_000_000, 'Слишком большой вес').multipleOf(10, 'Вес должен быть кратен 10 г')
export const participantsSchema = z.number().int('Введите целое число участников').min(1, 'Нужен хотя бы один участник').max(1_000_000, 'Слишком много участников')
const deliveryFields = { pickup: z.boolean(), address: z.string().trim().max(1000, 'Адрес слишком длинный') }
const quotedPrice = z.string().regex(/^(0|[1-9]\d{0,7})(\.\d{1,4})?$/, 'Проверьте цену').optional()
export const draftItemInputSchema = z.object({ teaId: z.uuid(), grams: gramsSchema, quotedPrice, ...deliveryFields }).refine((value) => value.pickup || value.address.length > 0, { path: ['address'], message: 'Укажите адрес доставки' })
export const orderInputSchema = z.object({ lines: z.array(z.object({ teaId: z.uuid(), grams: gramsSchema })).min(1, 'Добавьте чай в заказ').max(100, 'Слишком много позиций'), ...deliveryFields }).refine((value) => value.pickup || value.address.length > 0, { path: ['address'], message: 'Укажите адрес доставки' }).refine((value) => new Set(value.lines.map((line) => line.teaId)).size === value.lines.length, { path: ['lines'], message: 'Объедините одинаковые чаи в одну позицию' })
export const bookingInputSchema = z.object({ id: z.uuid(), itemId: z.uuid(), date: z.iso.date('Выберите дату'), startHour: z.number().int().min(10).max(21), endHour: z.number().int().min(11).max(22), allDay: z.boolean(), quotedPrice }).refine((value) => value.allDay || value.endHour > value.startHour, { path: ['endHour'], message: 'Окончание должно быть позже начала' })
export const attendanceInputSchema = z.object({ id: z.uuid(), itemId: z.uuid(), participants: participantsSchema, quotedPrice })
export const participantsInputSchema = z.object({ participants: participantsSchema })
export const requestStatusInputSchema = z.object({ status: z.enum(['confirmed', 'completed', 'cancelled']) })
export const requestQuerySchema = z.object({ kind: catalogKindSchema, space: z.string().trim().max(160).optional(), from: z.iso.datetime({ local: true }).optional(), to: z.iso.datetime({ local: true }).optional() })
export const availabilityQuerySchema = z.object({ itemId: z.uuid(), date: z.iso.date('Выберите дату') })
export const availabilitySchema = z.object({ occupied: z.array(z.object({ startsAt: z.iso.datetime(), endsAt: z.iso.datetime() })), opensAt: z.literal(10), closesAt: z.literal(22) })
export const customerRequestSchema = z.object({
  id: z.uuid(), kind: catalogKindSchema, status: requestStatusSchema, createdAt: z.iso.datetime(),
  user: z.object({ id: z.string(), nickname: z.string().nullable(), email: z.string(), telegram: z.string().nullable() }),
  itemId: z.uuid().nullable(), name: z.string(), startsAt: z.iso.datetime().nullable(), endsAt: z.iso.datetime().nullable(), allDay: z.boolean(), participants: z.number().nullable(),
  pickup: z.boolean(), address: z.string(), unitPrice: z.string().nullable(), total: z.string(), notificationState: z.enum(['pending', 'sent', 'none']),
  lines: z.array(z.object({ teaId: z.uuid(), name: z.string(), grams: z.number(), unitPrice: z.string() })),
})
export const requestResponseSchema = z.object({ item: customerRequestSchema })
export const requestListSchema = z.object({ items: z.array(customerRequestSchema) })
export const requestMessageSchema = z.object({ type: z.literal('tea-request-saved'), message: z.string().max(400), kind: catalogKindSchema })
export type CustomerRequest = z.infer<typeof customerRequestSchema>
export type DraftItemInput = z.infer<typeof draftItemInputSchema>
export type OrderInput = z.infer<typeof orderInputSchema>
export type BookingInput = z.infer<typeof bookingInputSchema>
export type AttendanceInput = z.infer<typeof attendanceInputSchema>
export type RequestQuery = z.infer<typeof requestQuerySchema>

import { z } from 'zod'

const displayNameSchema = z
  .union([z.string().trim().min(2).max(80), z.literal('')])
  .optional()
  .transform((value) => {
    if (value === '' || value === undefined) return undefined
    return value
  })

export const emailSchema = z.string().trim().toLowerCase().email('Введите корректную электронную почту').max(254, 'Электронная почта должна содержать не более 254 символов')

export const passwordSchema = z
  .string()
  .min(8, 'Пароль должен содержать не менее 8 символов')
  .max(128, 'Пароль должен содержать не более 128 символов')
  .regex(/^[\x21-\x7e]+$/, 'Используйте латиницу, цифры и знаки без пробелов')
  .regex(/[A-Z]/, 'Добавьте заглавную латинскую букву')
  .regex(/[0-9]/, 'Добавьте цифру')
  .regex(/[^A-Za-z0-9]/, 'Добавьте специальный знак, например !, @, #, $, % или &')

export const nicknameSchema = z.string().min(1, 'Введите никнейм').max(15, 'Никнейм должен содержать не более 15 символов').regex(/^[\x21-\x7e]+$/, 'Используйте латиницу, цифры и знаки без пробелов').regex(/[A-Za-z]/, 'Добавьте хотя бы одну букву')
export const telegramSchema = z.string().trim().max(33, 'Имя Telegram должно содержать не более 33 символов').regex(/^@?[A-Za-z0-9_]{5,32}$/, 'Введите имя Telegram').or(z.literal('')).optional()
export const authAudienceSchema = z.enum(['client', 'admin'])
export type AuthAudience = z.infer<typeof authAudienceSchema>
export const authSessionConfig = {
  client: { path: '/api/auth', cookieName: 'manuscript_tea_refresh' },
  admin: { path: '/api/auth/admin', cookieName: 'manuscript_tea_admin_refresh' },
} as const

export const userRoleSchema = z.enum(['user', 'support', 'master'])

export const userSchema = z.object({
  id: z.string(),
  nickname: z.string().nullable(),
  telegram: z.string().nullable(),
  email: emailSchema,
  displayName: z.string().nullable(),
  role: userRoleSchema,
  createdAt: z.string().datetime(),
})

export const registerRequestSchema = z.object({
  nickname: nicknameSchema,
  telegram: telegramSchema,
  email: emailSchema,
  password: passwordSchema,
  displayName: displayNameSchema,
})

export const loginRequestSchema = z.object({
  nickname: nicknameSchema,
  password: z.string().min(1, 'Введите пароль').max(128, 'Пароль должен содержать не более 128 символов'),
})

export const changePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1, 'Введите пароль').max(128, 'Пароль должен содержать не более 128 символов'),
  password: passwordSchema,
})

export const passwordResetRequestSchema = z.object({
  email: emailSchema,
})

export const passwordResetRequestResponseSchema = z.object({
  accepted: z.literal(true),
})

export const passwordResetConfirmRequestSchema = z.object({
  token: z.string().trim().min(43).max(256),
  password: passwordSchema,
})

export const cookieRefreshRequestSchema = z.object({}).strict().optional().default({})
export const cookieLogoutRequestSchema = z.object({}).strict().optional().default({})

export const tokenRefreshRequestSchema = z.object({
  refreshToken: z.string().min(32),
})

export const tokenLogoutRequestSchema = tokenRefreshRequestSchema

export const cookieAuthResponseSchema = z.object({
  user: userSchema,
  accessToken: z.string(),
}).strict()

export const tokenAuthResponseSchema = cookieAuthResponseSchema.extend({
  refreshToken: z.string(),
})

export const cookieRefreshResponseSchema = z.object({
  accessToken: z.string(),
}).strict()

export const tokenRefreshResponseSchema = cookieRefreshResponseSchema.extend({
  refreshToken: z.string(),
})

export const meResponseSchema = z.object({
  user: userSchema,
})

export type UserDto = z.infer<typeof userSchema>
export type UserRole = z.infer<typeof userRoleSchema>
export type RegisterRequest = z.input<typeof registerRequestSchema>
export type RegisterPayload = z.output<typeof registerRequestSchema>
export type LoginRequest = z.infer<typeof loginRequestSchema>
export type PasswordResetRequest = z.infer<typeof passwordResetRequestSchema>
export type PasswordResetRequestResponse = z.infer<typeof passwordResetRequestResponseSchema>
export type PasswordResetConfirmRequest = z.infer<typeof passwordResetConfirmRequestSchema>
export type CookieRefreshRequest = z.infer<typeof cookieRefreshRequestSchema>
export type CookieLogoutRequest = z.infer<typeof cookieLogoutRequestSchema>
export type TokenRefreshRequest = z.infer<typeof tokenRefreshRequestSchema>
export type TokenLogoutRequest = z.infer<typeof tokenLogoutRequestSchema>
export type CookieAuthResponse = z.infer<typeof cookieAuthResponseSchema>
export type TokenAuthResponse = z.infer<typeof tokenAuthResponseSchema>
export type CookieRefreshResponse = z.infer<typeof cookieRefreshResponseSchema>
export type TokenRefreshResponse = z.infer<typeof tokenRefreshResponseSchema>
export type MeResponse = z.infer<typeof meResponseSchema>

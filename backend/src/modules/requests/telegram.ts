import { z } from 'zod'
import type { BackendRuntime } from '../../runtime'
import { TerminalTaskError } from '../../outbox'

const payloadSchema = z.object({ requestId: z.uuid(), revision: z.number().int().positive(), text: z.string().min(1) })
const telegramResponseSchema = z.object({ ok: z.boolean() })

export async function deliverTelegramNotification(payload: unknown, runtime: Pick<BackendRuntime, 'env' | 'prisma'>, signal: AbortSignal, send: (url: string, options: RequestInit) => Promise<Response> = fetch) {
  const parsed = payloadSchema.safeParse(payload)
  if (!parsed.success) throw new TerminalTaskError('Invalid request notification payload')
  if (!runtime.env.TELEGRAM_BOT_TOKEN || !runtime.env.TELEGRAM_CHAT_ID) throw new Error('Telegram delivery is not configured')
  for (const text of parsed.data.text.match(/[^]{1,4000}/gu) ?? []) {
    const result = await send('https://api.telegram.org/bot' + runtime.env.TELEGRAM_BOT_TOKEN + '/sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: runtime.env.TELEGRAM_CHAT_ID, text }), signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]) }).catch(() => { throw new Error('Telegram connection failed') })
    if (!result.ok) throw new Error('Telegram rejected notification: HTTP ' + result.status)
    if (!telegramResponseSchema.parse(await result.json()).ok) throw new Error('Telegram did not accept notification')
  }
  await runtime.prisma.customerRequest.updateMany({ where: { id: parsed.data.requestId, revision: parsed.data.revision }, data: { notificationState: 'sent' } })
}

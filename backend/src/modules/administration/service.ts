import type { AdminUserCreate, AdminUserInput } from '@manuscript/contracts'
import { acquireUserAuthenticationAuthorityLock, acquireUserRoleMutationLock, type DbClient, userAuthorityTransitionTransactionOptions } from '../../db'
import { Prisma } from '../../generated/prisma/client'
import { AppError } from '../../http/errors'
import { toBaseUserDto } from '../auth'

export class AdministrationService {
  constructor(private readonly db: DbClient) {}

  async list() {
    const items = await this.db.user.findMany({ orderBy: { createdAt: 'desc' } })
    return { items: items.map(toBaseUserDto) }
  }

  async create(actorId: string, input: AdminUserCreate) {
    const passwordHash = await Bun.password.hash(input.password, { algorithm: 'argon2id' })
    return this.mutate(async () => this.db.$transaction(async (tx) => {
      await acquireUserRoleMutationLock(tx)
      await acquireUserAuthenticationAuthorityLock(tx, actorId)
      const actor = await tx.user.findUniqueOrThrow({ where: { id: actorId } })
      assertAdministrator(actor.role)
      if (actor.role === 'support' && input.role === 'master') throw new AppError(403, 'FORBIDDEN', 'Саппорт не может создавать мастеров')
      const { password: _password, ...fields } = input
      return { user: toBaseUserDto(await tx.user.create({ data: { ...fields, telegram: input.telegram || null, passwordHash } })) }
    }, userAuthorityTransitionTransactionOptions))
  }

  async update(actorId: string, id: string, input: AdminUserInput) {
    return this.mutate(async () => this.db.$transaction(async (tx) => {
      await acquireUserRoleMutationLock(tx)
      for (const userId of [...new Set([actorId, id])].sort()) await acquireUserAuthenticationAuthorityLock(tx, userId)
      const actor = await tx.user.findUniqueOrThrow({ where: { id: actorId } })
      assertAdministrator(actor.role)
      const target = await tx.user.findUnique({ where: { id } })
      if (!target) throw new AppError(404, 'NOT_FOUND', 'Пользователь не найден')
      if (actor.role === 'support' && (target.role === 'master' || input.role === 'master')) throw new AppError(403, 'FORBIDDEN', 'Саппорт не может изменять мастеров или назначать их роль')
      if (target.role === 'master' && input.role !== 'master' && await tx.user.count({ where: { role: 'master', passwordHash: { not: null } } }) <= 1) {
        throw new AppError(409, 'LAST_MASTER_REQUIRED', 'В системе должен остаться хотя бы один мастер')
      }
      const user = await tx.user.update({ where: { id }, data: { ...input, telegram: input.telegram || null } })
      if (target.role !== input.role || target.nickname !== input.nickname || target.email !== input.email) {
        await tx.authSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } })
      }
      return { user: toBaseUserDto(user) }
    }, userAuthorityTransitionTransactionOptions))
  }

  async password(actorId: string, id: string, password: string) {
    const passwordHash = await Bun.password.hash(password, { algorithm: 'argon2id' })
    return this.db.$transaction(async (tx) => {
      await acquireUserRoleMutationLock(tx)
      for (const userId of [...new Set([actorId, id])].sort()) await acquireUserAuthenticationAuthorityLock(tx, userId)
      const actor = await tx.user.findUniqueOrThrow({ where: { id: actorId } })
      assertAdministrator(actor.role)
      const target = await tx.user.findUnique({ where: { id } })
      if (!target) throw new AppError(404, 'NOT_FOUND', 'Пользователь не найден')
      if (actor.role === 'support' && target.role === 'master') throw new AppError(403, 'FORBIDDEN', 'Саппорт не может менять пароль мастера')
      await tx.user.update({ where: { id }, data: { passwordHash } })
      await tx.authSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } })
      return { success: true as const }
    }, userAuthorityTransitionTransactionOptions)
  }

  private async mutate<T>(operation: () => Promise<T>) {
    try { return await operation() } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new AppError(409, 'CONFLICT', 'Никнейм или электронная почта уже заняты')
      throw error
    }
  }
}

function assertAdministrator(role: string) {
  if (role !== 'master' && role !== 'support') throw new AppError(403, 'FORBIDDEN', 'Требуются права администратора')
}

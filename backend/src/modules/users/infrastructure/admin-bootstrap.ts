import type { DbClient } from '../../../db'
import type { AdminSeedConfig } from '../domain/admin-seed-config'
export { parseAdminSeedConfig } from '../domain/admin-seed-config'

export async function bootstrapAdmin(db: DbClient, config: AdminSeedConfig) {
  const existing = await db.user.findUnique({ where: { email: config.email } })
  if (existing) {
    if (existing.role !== 'master') throw new Error('Bootstrap email belongs to an account without the master role')
    return { email: existing.email, locked: existing.passwordHash === null }
  }
  const master = await db.user.upsert({
    where: { email: config.email },
    create: { email: config.email, nickname: 'master', role: 'master', passwordHash: config.password ? await Bun.password.hash(config.password, { algorithm: 'argon2id' }) : null },
    update: {},
  })
  if (master.role !== 'master') throw new Error('Bootstrap email belongs to an account without the master role')
  return { email: master.email, locked: master.passwordHash === null }
}

export async function assertLoginCapableAdmin(db: DbClient) {
  if (await db.user.count({ where: { role: 'master', passwordHash: { not: null }, nickname: { not: null } } }) === 0) {
    throw new Error('Deployment requires at least one master with a nickname and password')
  }
}


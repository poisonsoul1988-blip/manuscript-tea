import { z } from 'zod'
import { catalogInputSchema } from '@manuscript/contracts'
import { createPrisma } from '../src/db'
import { loadBackgroundEnv } from '../src/env'
import { CatalogService } from '../src/modules/catalog'
import { createPrivateStorage } from '../src/storage'
import { deployDatabase } from './deploy-database'

const config = z.object({
  CONFIRM_DEMO_DATABASE_INIT: z.literal('manuscript-tea-demo'),
  RAILWAY_ENVIRONMENT_NAME: z.literal('demo'),
  DATABASE_BOOTSTRAP_URL: z.string().url(),
  DATABASE_RUNTIME_PASSWORD: z.string().regex(/^[a-f0-9]{64}$/),
}).parse(process.env)
const env = loadBackgroundEnv(process.env)
const bootstrapUrl = new URL(config.DATABASE_BOOTSTRAP_URL)
const runtimeUrl = new URL(env.DATABASE_URL)
if (!bootstrapUrl.hostname.endsWith('.railway.internal') || bootstrapUrl.hostname !== runtimeUrl.hostname || bootstrapUrl.pathname !== runtimeUrl.pathname || runtimeUrl.username !== 'manuscript_runtime') {
  throw new Error('Demo initialization requires the same private Railway database and the dedicated runtime login')
}
const owner = createPrisma(config.DATABASE_BOOTSTRAP_URL)
try {
  const roles = await owner.$queryRaw<{ rolname: string }[]>`SELECT rolname FROM pg_roles WHERE rolname = 'manuscript_runtime'`
  if (roles.length === 0) {
    // PostgreSQL role DDL cannot bind a password parameter. The boundary accepts hex only.
    await owner.$executeRawUnsafe(`CREATE ROLE manuscript_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${config.DATABASE_RUNTIME_PASSWORD}'`)
  }
} finally {
  await owner.$disconnect()
}
await deployDatabase({ ...process.env, DATABASE_URL: config.DATABASE_BOOTSTRAP_URL, DATABASE_RUNTIME_USER: 'manuscript_runtime' })

const db = createPrisma(env.DATABASE_URL)
const service = new CatalogService(db, createPrivateStorage(env).storage)
const records = z.array(z.object({ image: z.string().regex(/^[a-z0-9-]+\.png$/) }).loose()).parse(await Bun.file(new URL('../content/catalog.json', import.meta.url)).json())
try {
  for (const { image, ...source } of records) {
    const input = catalogInputSchema.parse({ photoId: null, published: true, pricePerGram: null, pricePerHour: null, pricePerDay: null, localStart: null, capacity: null, ...source, quantityGrams: source.kind === 'tea' ? 1000 : null, participationPrice: source.kind === 'event' ? '20' : null })
    if (await db.catalogItem.findFirst({ where: { kind: input.kind, name: input.name } })) continue
    const bytes = await Bun.file(new URL('../content/images/' + image, import.meta.url)).arrayBuffer()
    const photo = await service.upload(new File([bytes], image, { type: 'image/png' }))
    await service.save({ ...input, photoId: photo.id })
    console.log('Demo catalog imported: ' + input.name)
  }
} finally {
  await db.$disconnect()
}
console.log('Demo initialization completed. Remove bootstrap variables before starting the scheduler.')

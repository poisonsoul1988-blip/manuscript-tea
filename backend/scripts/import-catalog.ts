import 'dotenv/config'
import { z } from 'zod'
import { catalogInputSchema } from '@manuscript/contracts'
import { createPrisma } from '../src/db'
import { loadEnv } from '../src/env'
import { createPrivateStorage } from '../src/storage'
import { CatalogService } from '../src/modules/catalog'

const sourceSchema = z.array(z.object({ image: z.string().regex(/^[a-z0-9-]+\.png$/), kind: z.enum(['tea', 'space', 'event']), name: z.string(), description: z.string(), pricePerGram: z.string().optional(), pricePerHour: z.string().optional(), pricePerDay: z.string().optional(), localStart: z.string().optional(), capacity: z.number().optional() }))
const env = loadEnv(process.env)
if (env.NODE_ENV === 'production') throw new Error('Initial content import is a local setup operation')
const db = createPrisma(env.DATABASE_URL)
const service = new CatalogService(db, createPrivateStorage(env).storage)
const records = sourceSchema.parse(await Bun.file(new URL('../content/catalog.json', import.meta.url)).json())
try {
  for (const record of records) {
    if (await db.catalogItem.findFirst({ where: { kind: record.kind, name: record.name } })) { console.log('Already imported: ' + record.name); continue }
    const bytes = await Bun.file(new URL('../content/images/' + record.image, import.meta.url)).arrayBuffer()
    const photo = await service.upload(new File([bytes], record.image, { type: 'image/png' }))
    await service.save(catalogInputSchema.parse({ kind: record.kind, name: record.name, description: record.description, photoId: photo.id, published: true, pricePerGram: record.pricePerGram ?? null, quantityGrams: null, pricePerHour: record.pricePerHour ?? null, pricePerDay: record.pricePerDay ?? null, participationPrice: null, localStart: record.localStart ?? null, capacity: record.capacity ?? null }))
    console.log('Imported: ' + record.name)
  }
} finally { await db.$disconnect() }

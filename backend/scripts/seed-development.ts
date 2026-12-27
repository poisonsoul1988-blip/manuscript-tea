import 'dotenv/config'
import { emailSchema, passwordSchema } from '@manuscript/contracts'
import { createPrisma } from '../src/db'
import { bootstrapAdmin } from '../src/modules/users/infrastructure/admin-bootstrap'

if (process.env.NODE_ENV === 'production') throw new Error('Use db:deploy in production')
const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(databaseUrl).hostname)) throw new Error('Development setup requires a loopback PostgreSQL URL')
const email = emailSchema.parse(process.env.MASTER_EMAIL)
const password = passwordSchema.parse(process.env.MASTER_PASSWORD)
const db = createPrisma(databaseUrl)
try {
  await bootstrapAdmin(db, { email, password })
  console.log('Initial master is ready. Nickname: master. Credentials remain in backend/.env. Existing passwords are not changed.')
} finally { await db.$disconnect() }


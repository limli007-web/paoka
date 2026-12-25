import { buildApp } from './app.ts'
import { connect, migrate } from './db.ts'
import { smtpMailer } from './mail.ts'

const db = connect()
db.on('error', (e) => console.error('資料庫連線中斷', e.message))
await migrate(db)
const app = await buildApp({ db, logger: true, uploads: process.env.UPLOADS_DIR, sendMail: smtpMailer() })
await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 3000) })
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => { await app.close(); await db.end() })
}

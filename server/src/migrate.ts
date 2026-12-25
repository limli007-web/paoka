import { connect, migrate } from './db.ts'
const db = connect()
await migrate(db)
await db.end()
console.log('資料庫結構已更新')

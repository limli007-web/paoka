import { connect } from './db.ts'
const email = process.argv[2]
if (!email) throw new Error('用法：npm run make-admin -- you@example.com')
const db = connect()
const { rowCount } = await db.query('update users set is_admin = true where lower(email) = lower($1)', [email])
await db.end()
console.log(rowCount ? `${email} 已設為管理員` : `找不到 ${email}，請先在 app 註冊`)

import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import type { FastifyRequest } from 'fastify'
import { HttpError, type Ctx } from './http.ts'

export type User = { id: number; email: string; displayName: string; isAdmin: boolean }
declare module 'fastify' {
  interface FastifyRequest { user: User | null }
}

const derive = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>
async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `${salt.toString('base64')}:${(await derive(password, salt, 64)).toString('base64')}`
}
async function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(':').map((s) => Buffer.from(s, 'base64')) as [Buffer, Buffer]
  return timingSafeEqual(await derive(password, salt, 64), hash)
}
const digest = (token: string) => createHash('sha256').update(token).digest()
const USER = 'u.id, u.email, u.display_name as "displayName", u.is_admin as "isAdmin"'

export function requireUser(req: FastifyRequest): User {
  if (!req.user) throw new HttpError(401, '請先登入')
  return req.user
}
export function requireAdmin(req: FastifyRequest): User {
  const user = requireUser(req)
  if (!user.isAdmin) throw new HttpError(403, '需要管理員權限')
  return user
}

export async function authRoutes({ app, db, sendMail }: Ctx) {
  // 帳號不存在時也做一次雜湊，回應時間才不會洩漏 Email 是否註冊過
  const decoy = await hashPassword(randomBytes(16).toString('hex'))
  const limited = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }

  app.decorateRequest('user', null)
  app.addHook('onRequest', async (req) => {
    const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1]
    if (!token) return
    const { rows } = await db.query<User>(
      `select ${USER} from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()`,
      [digest(token)],
    )
    req.user = rows[0] ?? null
  })

  async function startSession(user: User) {
    const token = randomBytes(32).toString('base64url')
    await db.query('delete from sessions where user_id = $1 and expires_at <= now()', [user.id])
    await db.query(`insert into sessions values ($1, $2, now() + interval '90 days')`, [digest(token), user.id])
    return { token, user }
  }

  app.post<{ Body: { email: string; password: string; displayName: string } }>('/auth/register', {
    ...limited,
    schema: {
      body: {
        type: 'object',
        required: ['email', 'password', 'displayName'],
        properties: {
          email: { type: 'string', maxLength: 254, pattern: '^\\s*[^\\s@]+@[^\\s@]+\\.[^\\s@]+\\s*$' },
          password: { type: 'string', minLength: 8, maxLength: 200 },
          displayName: { type: 'string', maxLength: 30, pattern: '\\S' },
        },
      },
    },
  }, async (req, reply) => {
    const { email, password, displayName } = req.body
    const { rows } = await db.query<User>(
      `insert into users as u (email, display_name, password_hash) values ($1, $2, $3)
       on conflict (lower(email)) do nothing returning ${USER}`,
      [email.trim(), displayName.trim(), await hashPassword(password)],
    )
    if (!rows[0]) throw new HttpError(409, '這個 Email 已經註冊過，請直接登入')
    return reply.code(201).send(await startSession(rows[0]))
  })

  app.post<{ Body: { email: string; password: string } }>('/auth/login', {
    ...limited,
    schema: {
      body: {
        type: 'object',
        required: ['email', 'password'],
        properties: { email: { type: 'string', maxLength: 300 }, password: { type: 'string', maxLength: 200 } },
      },
    },
  }, async (req) => {
    const { rows } = await db.query<User & { hash: string }>(
      `select ${USER}, u.password_hash as hash from users u where lower(email) = lower($1)`,
      [req.body.email.trim()],
    )
    const ok = await verifyPassword(req.body.password, rows[0]?.hash ?? decoy)
    if (!rows[0] || !ok) throw new HttpError(401, 'Email 或密碼不正確')
    const { hash: _, ...user } = rows[0]
    return startSession(user)
  })

  app.post<{ Body: { email: string } }>('/auth/forgot', {
    ...limited,
    schema: { body: { type: 'object', required: ['email'], properties: { email: { type: 'string', maxLength: 300 } } } },
  }, async (req, reply) => {
    if (!sendMail) throw new HttpError(503, '目前無法寄送重設信，請聯絡客服')
    // 不等結果就回應：無論 Email 是否註冊過，用戶端看到的都一樣
    void (async () => {
      const code = String(randomInt(100_000_000)).padStart(8, '0')
      const { rows } = await db.query<{ email: string }>(
        `with u as (select id, email from users where lower(email) = lower($1)),
              r as (insert into password_resets (user_id, code_hash) select id, $2 from u
                    on conflict (user_id) do update set code_hash = excluded.code_hash, attempts = 0, created_at = now()
                    where password_resets.created_at < now() - interval '1 minute' returning user_id)
         select email from u join r on r.user_id = u.id`,
        [req.body.email.trim(), await hashPassword(code)])
      if (rows[0]) await sendMail(rows[0].email, '跑咖重設密碼', `你的驗證碼是 ${code}，15 分鐘內有效。\n\n如果不是你本人操作，請忽略這封信，密碼不會改變。`)
    })().catch((e) => req.log.error(e))
    return reply.code(204).send()
  })

  app.post<{ Body: { email: string; code: string; password: string } }>('/auth/reset', {
    ...limited,
    schema: {
      body: {
        type: 'object',
        required: ['email', 'code', 'password'],
        properties: {
          email: { type: 'string', maxLength: 300 }, code: { type: 'string', maxLength: 20 },
          password: { type: 'string', minLength: 8, maxLength: 200 },
        },
      },
    },
  }, async (req) => {
    const wrong = new HttpError(400, '驗證碼不正確或已過期，請重新取得')
    // 先扣次數再比對，並發猜測也只有 5 次機會
    const { rows } = await db.query<User & { code: string }>(
      `update password_resets r set attempts = attempts + 1 from users u
       where u.id = r.user_id and lower(u.email) = lower($1) and r.attempts < 5 and r.created_at > now() - interval '15 minutes'
       returning ${USER}, r.code_hash as code`, [req.body.email.trim()])
    if (!rows[0] || !(await verifyPassword(req.body.code.trim(), rows[0].code))) throw wrong
    const { code, ...user } = rows[0]
    const { rowCount } = await db.query(
      `with used as (delete from password_resets where user_id = $1 and code_hash = $2 returning user_id),
            out as (delete from sessions where user_id in (select user_id from used))
       update users set password_hash = $3 where id in (select user_id from used)`,
      [user.id, code, await hashPassword(req.body.password)])
    if (!rowCount) throw wrong // 同一組驗證碼已被用掉
    return startSession(user)
  })

  app.post('/auth/logout', async (req, reply) => {
    const token = req.headers.authorization?.slice(7)
    if (token) await db.query('delete from sessions where token_hash = $1', [digest(token)])
    return reply.code(204).send()
  })

  app.get('/me', async (req) => requireUser(req))

  app.post<{ Body: { password: string } }>('/me/delete', {
    ...limited,
    schema: { body: { type: 'object', required: ['password'], properties: { password: { type: 'string', maxLength: 200 } } } },
  }, async (req, reply) => {
    const user = requireUser(req)
    const { rows } = await db.query('select password_hash from users where id = $1', [user.id])
    if (!(await verifyPassword(req.body.password, rows[0].password_hash))) throw new HttpError(403, '密碼不正確')
    await db.query('delete from users where id = $1', [user.id]) // 評論、收藏、登入狀態一併刪除
    return reply.code(204).send()
  })
}

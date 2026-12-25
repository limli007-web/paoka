import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import cors from '@fastify/cors'
import rateLimit from '@fastify/rate-limit'
import staticFiles from '@fastify/static'
import Fastify, { type FastifyError } from 'fastify'
import { adminRoutes } from './admin.ts'
import { authRoutes } from './auth.ts'
import { cafeRoutes } from './cafes.ts'
import type { Db } from './db.ts'
import type { Ctx } from './http.ts'
import type { SendMail } from './mail.ts'
import { moderationRoutes } from './moderation.ts'
import { privacyPage } from './privacy.ts'
import { socialRoutes } from './social.ts'
import { suggestionRoutes } from './suggestions.ts'

type Options = { db: Db; now?: () => Date; uploads?: string; logger?: boolean; rateLimits?: boolean; sendMail?: SendMail }

export async function buildApp({ db, now = () => new Date(), uploads = 'uploads', logger = false, rateLimits = true, sendMail }: Options) {
  const dir = resolve(uploads)
  mkdirSync(dir, { recursive: true })
  const app = Fastify({
    // 查詢字串含用戶座標，記錄時去掉
    logger: logger ? {
      serializers: { req: (r: { method: string; url: string }) => ({ method: r.method, url: r.url.split('?')[0] }) },
    } : false,
    trustProxy: process.env.TRUST_PROXY === '1',
  })
  app.setErrorHandler<FastifyError>((err, req, reply) => {
    const status = err.validation ? 400 : (err.statusCode ?? 500)
    if (status >= 500) req.log.error(err)
    const message = err.validation ? '輸入的資料格式不正確'
      : status === 429 ? '操作太頻繁，請稍後再試'
      : status === 413 ? '檔案太大，上限 5 MB'
      : status >= 500 ? '伺服器發生錯誤，請稍後再試'
      : err.message
    return reply.code(status).send({ message })
  })
  await app.register(cors, { methods: ['GET', 'PUT', 'POST', 'DELETE'] }) // 用 Bearer token，不用 cookie
  if (rateLimits) await app.register(rateLimit, { max: 300, timeWindow: '1 minute' })
  await app.register(staticFiles, { root: dir, prefix: '/uploads/', index: false, setHeaders: (reply) => { reply.header('X-Content-Type-Options', 'nosniff') } })

  const ctx: Ctx = { app, db, now, uploads: dir, sendMail }
  await authRoutes(ctx)
  cafeRoutes(ctx)
  socialRoutes(ctx)
  suggestionRoutes(ctx)
  adminRoutes(ctx)
  moderationRoutes(ctx)
  app.get('/privacy', async (_req, reply) =>
    reply.type('text/html; charset=utf-8').send(privacyPage(process.env.OPERATOR_NAME ?? '跑咖', process.env.CONTACT_EMAIL)))
  app.get('/health', async () => { await db.query('select 1'); return { ok: true } })
  return app
}

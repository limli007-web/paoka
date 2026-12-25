import { requireAdmin, requireUser } from './auth.ts'
import { HttpError, idParams, page, type Ctx } from './http.ts'

const id = { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER } as const
const target = { type: 'object', required: ['id', 'userId'], properties: { id, userId: id } } as const
type Target = { id: number; userId: number }
export const REASONS = ['騷擾或仇恨', '不實或廣告', '洩漏個資', '其他不當內容']

export function moderationRoutes({ app, db }: Ctx) {
  /** 檢舉後，檢舉人立刻看不到這則評論；其他人要等管理員處理 */
  app.post<{ Params: Target; Body: { reason: string } }>('/cafes/:id/reviews/:userId/report', {
    config: { rateLimit: { max: 30, timeWindow: '1 hour' } },
    schema: { params: target, body: { type: 'object', required: ['reason'], properties: { reason: { enum: REASONS } } } },
  }, async (req, reply) => {
    const user = requireUser(req)
    const { rowCount } = await db.query('select 1 from reviews where cafe_id = $1 and user_id = $2', [req.params.id, req.params.userId])
    if (!rowCount) throw new HttpError(404, '這則評論已經不存在')
    if (req.params.userId === user.id) throw new HttpError(400, '不能檢舉自己的評論')
    await db.query(
      `insert into review_reports (cafe_id, author_id, reporter_id, reason) values ($1, $2, $3, $4)
       on conflict (cafe_id, author_id, reporter_id) do update set reason = excluded.reason`,
      [req.params.id, req.params.userId, user.id, req.body.reason])
    return reply.code(204).send()
  })

  app.get('/blocks', async (req) => {
    const { rows } = await db.query(
      `select u.id, u.display_name as "displayName" from blocks b join users u on u.id = b.blocked_id
       where b.user_id = $1 order by b.created_at desc limit 500`, [requireUser(req).id])
    return { users: rows }
  })
  app.put<{ Params: { id: number } }>('/blocks/:id', { schema: { params: idParams } }, async (req, reply) => {
    const user = requireUser(req)
    if (req.params.id === user.id) throw new HttpError(400, '不能封鎖自己')
    const { rowCount } = await db.query('select 1 from users where id = $1', [req.params.id])
    if (!rowCount) throw new HttpError(404, '找不到這位用戶')
    await db.query('insert into blocks (user_id, blocked_id) values ($1, $2) on conflict do nothing', [user.id, req.params.id])
    return reply.code(204).send()
  })
  app.delete<{ Params: { id: number } }>('/blocks/:id', { schema: { params: idParams } }, async (req, reply) => {
    await db.query('delete from blocks where user_id = $1 and blocked_id = $2', [requireUser(req).id, req.params.id])
    return reply.code(204).send()
  })

  app.get<{ Querystring: { limit: number; offset: number } }>('/admin/reports', {
    schema: { querystring: { type: 'object', properties: page } },
  }, async (req) => {
    requireAdmin(req)
    const { rows } = await db.query(
      `select r.cafe_id as "cafeId", r.user_id as "userId", c.name as "cafeName", u.display_name as author, r.stars, r.comment,
         count(*)::int as reports, array_agg(distinct p.reason) as reasons
       from review_reports p join reviews r on r.cafe_id = p.cafe_id and r.user_id = p.author_id
         join cafes c on c.id = r.cafe_id join users u on u.id = r.user_id
       group by r.cafe_id, r.user_id, c.name, u.display_name
       order by count(*) desc, min(p.created_at) limit $1 offset $2`, [req.query.limit, req.query.offset])
    return { reports: rows }
  })
  app.post<{ Params: Target; Body: { remove: boolean } }>('/admin/reports/:id/:userId', {
    schema: { params: target, body: { type: 'object', required: ['remove'], properties: { remove: { type: 'boolean' } } } },
  }, async (req, reply) => {
    requireAdmin(req)
    // 移除評論時，相關檢舉會一併清掉
    await db.query(req.body.remove
      ? 'delete from reviews where cafe_id = $1 and user_id = $2'
      : 'delete from review_reports where cafe_id = $1 and author_id = $2', [req.params.id, req.params.userId])
    return reply.code(204).send()
  })
}

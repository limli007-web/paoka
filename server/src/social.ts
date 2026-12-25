import { FROM, SUMMARY } from './cafes.ts'
import { minuteOfWeek } from './hours.ts'
import { HttpError, idParams, page, position, type Ctx } from './http.ts'
import { requireUser } from './auth.ts'

export async function assertCafe(db: Ctx['db'], id: number) {
  const { rowCount } = await db.query('select 1 from cafes where id = $1', [id])
  if (!rowCount) throw new HttpError(404, '找不到這家店')
}

export function socialRoutes({ app, db, now }: Ctx) {
  app.get<{ Params: { id: number }; Querystring: { limit: number; offset: number } }>('/cafes/:id/reviews', {
    schema: { params: idParams, querystring: { type: 'object', properties: page } },
  }, async (req) => {
    const { limit, offset } = req.query
    const { rows } = await db.query(
      `select r.user_id as "userId", u.display_name as author, r.stars, r.comment, r.updated_at as "updatedAt"
       from reviews r join users u on u.id = r.user_id where r.cafe_id = $1
         and not exists (select 1 from blocks b where b.user_id = $4::bigint and b.blocked_id = r.user_id)
         and not exists (select 1 from review_reports p where p.reporter_id = $4::bigint and p.cafe_id = r.cafe_id and p.author_id = r.user_id)
       order by r.updated_at desc, r.user_id limit $2 offset $3`,
      [req.params.id, limit + 1, offset, req.user?.id ?? null],
    )
    return { reviews: rows.slice(0, limit), hasMore: rows.length > limit }
  })

  app.put<{ Params: { id: number }; Body: { stars: number; comment: string } }>('/cafes/:id/review', {
    schema: {
      params: idParams,
      body: {
        type: 'object',
        required: ['stars'],
        properties: {
          stars: { type: 'integer', minimum: 1, maximum: 5 },
          comment: { type: 'string', maxLength: 1000, default: '' },
        },
      },
    },
  }, async (req, reply) => {
    const user = requireUser(req)
    await assertCafe(db, req.params.id)
    await db.query(
      `insert into reviews (cafe_id, user_id, stars, comment) values ($1, $2, $3, $4)
       on conflict (cafe_id, user_id) do update set stars = excluded.stars, comment = excluded.comment, updated_at = now()`,
      [req.params.id, user.id, req.body.stars, req.body.comment.trim()],
    )
    return reply.code(204).send()
  })

  app.delete<{ Params: { id: number } }>('/cafes/:id/review', { schema: { params: idParams } }, async (req, reply) => {
    await db.query('delete from reviews where cafe_id = $1 and user_id = $2', [req.params.id, requireUser(req).id])
    return reply.code(204).send()
  })

  app.get<{ Querystring: { lat?: number; lng?: number } }>('/favorites', {
    schema: { querystring: { type: 'object', properties: position } },
  }, async (req) => {
    const user = requireUser(req)
    const { rows } = await db.query(
      `select ${SUMMARY}, c.closed ${FROM} join favorites mine on mine.cafe_id = c.id and mine.user_id = $4::bigint
       order by mine.created_at desc, c.id limit 500`,
      [req.query.lat ?? null, req.query.lng ?? null, minuteOfWeek(now()), user.id],
    )
    return { cafes: rows }
  })

  app.put<{ Params: { id: number } }>('/favorites/:id', { schema: { params: idParams } }, async (req, reply) => {
    const user = requireUser(req)
    await assertCafe(db, req.params.id)
    await db.query('insert into favorites (user_id, cafe_id) values ($1, $2) on conflict do nothing', [user.id, req.params.id])
    return reply.code(204).send()
  })

  app.delete<{ Params: { id: number } }>('/favorites/:id', { schema: { params: idParams } }, async (req, reply) => {
    await db.query('delete from favorites where user_id = $1 and cafe_id = $2', [requireUser(req).id, req.params.id])
    return reply.code(204).send()
  })
}

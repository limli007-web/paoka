import { randomUUID } from 'node:crypto'
import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { transaction } from './db.ts'
import { FIELDS, saveHours } from './fields.ts'
import { parseHours } from './hours.ts'
import { HttpError, idParams, page, type Ctx } from './http.ts'
import { requireAdmin, requireUser } from './auth.ts'
import { assertCafe } from './social.ts'

const MENU = 'menuPhoto'

function imageExtension(b: Buffer): 'jpg' | 'png' | null {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg'
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png'
  return null
}

export function suggestionRoutes({ app, db, uploads }: Ctx) {
  const limited = { config: { rateLimit: { max: 30, timeWindow: '1 hour' } } }
  app.addContentTypeParser(['image/jpeg', 'image/png'], { parseAs: 'buffer', bodyLimit: 5 * 1024 * 1024 }, (_req, body, done) => done(null, body))

  const add = (cafeId: number, userId: number, field: string, value: string) =>
    db.query('insert into suggestions (cafe_id, user_id, field, value) values ($1, $2, $3, $4)', [cafeId, userId, field, value])

  app.post<{ Params: { id: number }; Body: { field: string; value: string } }>('/cafes/:id/suggestions', {
    ...limited,
    schema: {
      params: idParams,
      body: {
        type: 'object',
        required: ['field', 'value'],
        properties: { field: { enum: Object.keys(FIELDS) }, value: { type: 'string', maxLength: 500 } },
      },
    },
  }, async (req, reply) => {
    const user = requireUser(req)
    const field = FIELDS[req.body.field]!
    const value = field.parse(req.body.value)
    if (value === null) throw new HttpError(400, field.hint)
    await assertCafe(db, req.params.id)
    await add(req.params.id, user.id, req.body.field, String(value))
    return reply.code(201).send({})
  })

  app.post<{ Params: { id: number }; Body: Buffer }>('/cafes/:id/menu-photos', {
    ...limited, bodyLimit: 5 * 1024 * 1024, schema: { params: idParams },
  }, async (req, reply) => {
    const user = requireUser(req)
    const ext = Buffer.isBuffer(req.body) && imageExtension(req.body)
    if (!ext) throw new HttpError(400, '請上傳 JPG 或 PNG 圖片')
    await assertCafe(db, req.params.id)
    const file = `${randomUUID()}.${ext}`
    await writeFile(join(uploads, file), req.body)
    await add(req.params.id, user.id, MENU, file)
    return reply.code(201).send({})
  })

  app.get<{ Querystring: { limit: number; offset: number } }>('/admin/suggestions', {
    schema: { querystring: { type: 'object', properties: page } },
  }, async (req) => {
    requireAdmin(req)
    const { rows } = await db.query(
      `select s.id, s.field, s.value, s.created_at as "createdAt", c.id as "cafeId", c.name as "cafeName", u.display_name as author,
         to_jsonb(c) as cafe
       from suggestions s join cafes c on c.id = s.cafe_id left join users u on u.id = s.user_id
       where s.status = 'pending' order by s.id limit $1 offset $2`,
      [req.query.limit, req.query.offset],
    )
    return {
      suggestions: rows.map(({ cafe, ...s }) => ({
        ...s,
        value: s.field === MENU ? `/uploads/${s.value}` : s.value,
        current: s.field === MENU ? null : cafe[FIELDS[s.field]!.column]?.toString() ?? null,
      })),
    }
  })

  app.post<{ Params: { id: number }; Body: { approve: boolean } }>('/admin/suggestions/:id', {
    schema: {
      params: idParams,
      body: { type: 'object', required: ['approve'], properties: { approve: { type: 'boolean' } } },
    },
  }, async (req, reply) => {
    requireAdmin(req)
    const { approve } = req.body
    const s = await transaction(db, async (c) => {
      // 只有還在 pending 的能改狀態，兩個管理員同時按也只會套用一次
      const { rows } = await c.query(
        `update suggestions set status = $2 where id = $1 and status = 'pending' returning cafe_id, field, value`,
        [req.params.id, approve ? 'approved' : 'rejected'],
      )
      if (!rows[0]) throw new HttpError(409, '這筆回報已經處理過了')
      const { cafe_id, field, value } = rows[0]
      if (approve && field === MENU) {
        await c.query('insert into menu_photos (file, cafe_id) values ($1, $2)', [value, cafe_id])
      } else if (approve) {
        const { column, parse } = FIELDS[field]!
        await c.query(
          `update cafes set ${column} = $2, reviewed_fields = array_append(array_remove(reviewed_fields, $3), $3) where id = $1`,
          [cafe_id, parse(value), column],
        )
        if (field === 'hours') await saveHours(c, cafe_id, parseHours(value))
      }
      return rows[0]
    })
    if (!approve && s.field === MENU) await rm(join(uploads, s.value), { force: true })
    return reply.code(204).send()
  })
}

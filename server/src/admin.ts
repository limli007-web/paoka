import { requireAdmin } from './auth.ts'
import { transaction } from './db.ts'
import { extractFacts } from './extract.ts'
import { FIELDS, parseWebsite, saveHours } from './fields.ts'
import { parseHours } from './hours.ts'
import { HttpError, position, type Ctx } from './http.ts'

type Edit = { id?: number; lat?: number; lng?: number; fields: Record<string, string>; sourceUrl?: string }

export function adminRoutes({ app, db }: Ctx) {
  /** 拆解貼文並找出可能是同一家的店 */
  app.post<{ Body: { text: string } }>('/admin/extract', {
    schema: { body: { type: 'object', required: ['text'], properties: { text: { type: 'string', minLength: 1, maxLength: 20000 } } } },
  }, async (req) => {
    requireAdmin(req)
    const fields = extractFacts(req.body.text)
    const { rows: matches } = fields.name || fields.instagram
      ? await db.query(
          `select id, name, address from cafes
           where ($1 <> '' and (strpos(lower(name), lower($1)) > 0 or strpos(lower($1), lower(name)) > 0))
              or ($2 <> '' and lower(instagram) = lower($2))
           order by char_length(name) desc limit 5`,
          [fields.name, fields.instagram])
      : { rows: [] }
    return { fields, matches }
  })

  /** 取得可編輯的原始值 */
  app.get<{ Querystring: { id: number } }>('/admin/cafe', {
    schema: { querystring: { type: 'object', required: ['id'], properties: { id: { type: 'integer', minimum: 1 } } } },
  }, async (req) => {
    requireAdmin(req)
    const { rows } = await db.query('select * from cafes where id = $1', [req.query.id])
    if (!rows[0]) throw new HttpError(404, '找不到這家店')
    return { fields: Object.fromEntries(Object.entries(FIELDS).map(([k, f]) => [k, rows[0][f.column]?.toString() ?? ''])) }
  })

  /** 新增或修改店家。空字串代表「未知」。只送有改動的欄位。 */
  app.post<{ Body: Edit }>('/admin/cafe', {
    schema: {
      body: {
        type: 'object',
        required: ['fields'],
        properties: {
          id: { type: 'integer', minimum: 1 }, ...position,
          sourceUrl: { type: 'string', maxLength: 500 },
          fields: { type: 'object', additionalProperties: { type: 'string', maxLength: 500 }, propertyNames: { enum: Object.keys(FIELDS) } },
        },
      },
    },
  }, async (req) => {
    requireAdmin(req)
    const { id, lat, lng, fields, sourceUrl } = req.body
    const values: Record<string, unknown> = {}
    for (const [key, raw] of Object.entries(fields)) {
      const field = FIELDS[key]!
      const clearable = key !== 'name' && key !== 'closed'
      const value = raw.trim() === '' && clearable ? null : field.parse(raw)
      if (value === null && !(raw.trim() === '' && clearable)) throw new HttpError(400, field.hint)
      values[field.column] = value
    }
    const source = sourceUrl?.trim() ? parseWebsite(sourceUrl) : null
    if (sourceUrl?.trim() && !source) throw new HttpError(400, '原文連結需為 http 或 https 網址')
    if (!id) {
      if (!values.name) throw new HttpError(400, '請填店名')
      if (lat === undefined || lng === undefined) throw new HttpError(400, '新增店家需要座標')
      Object.assign(values, { lat, lng })
    }
    const cols = Object.keys(values)
    const reviewed = cols.filter((c) => c !== 'lat' && c !== 'lng')
    return transaction(db, async (c) => {
      let cafeId = id
      if (!cafeId) {
        const { rows } = await c.query(
          `insert into cafes (${cols}, reviewed_fields) values (${cols.map((_, i) => `$${i + 1}`)}, $${cols.length + 1}) returning id`,
          [...Object.values(values), reviewed])
        cafeId = rows[0].id as number
      } else {
        const sets = cols.map((col, i) => `${col} = $${i + 3}, `).join('')
        const { rowCount } = await c.query(
          `update cafes set ${sets} reviewed_fields = array(select distinct unnest(reviewed_fields || $2::text[])) where id = $1`,
          [cafeId, reviewed, ...Object.values(values)])
        if (!rowCount) throw new HttpError(404, '找不到這家店')
      }
      if ('hours' in fields) await saveHours(c, cafeId, parseHours(fields.hours!))
      if (source) await c.query('insert into cafe_links (cafe_id, url) values ($1, $2) on conflict do nothing', [cafeId, source])
      return { id: cafeId }
    })
  })
}

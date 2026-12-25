import { formatHours, minuteOfWeek, type Span } from './hours.ts'
import { HttpError, idParams, page, position, type Ctx } from './http.ts'
import { requireUser } from './auth.ts'

export const MIN_SCORE = 4.3
export const MIN_VOTES = 10
export const NEARBY_M = 1500

/** 列表用欄位。$1 緯度、$2 經度（可為 null）、$3 現在是本週第幾分鐘、$4 用戶 id（可為 null）。 */
export const SUMMARY = `
  c.id, c.name, c.address, c.lat, c.lng,
  c.price_level as "priceLevel", c.quiet, c.has_sockets as "hasSockets", c.has_wifi as "hasWifi",
  c.no_time_limit as "noTimeLimit", c.star_count as votes,
  case when c.star_count > 0 then bayes_score(m.mean, c.star_sum, c.star_count) end as score,
  distance_m($1::float8, $2::float8, c.lat, c.lng) as distance,
  is_open(c.id, $3::int) as "openNow", minutes_left(c.id, $3::int) as "minutesLeft",
  exists (select 1 from favorites f where f.cafe_id = c.id and f.user_id = $4::bigint) as "isFavorite"`
/** offset 0 讓全站平均只算一次；少了它，Postgres 會攤平子查詢、每一列都重算 */
export const FROM = 'from cafes c cross join (select site_mean() as mean offset 0) m'

/** 高分、近、沒評過、沒倒、不是已知休息中。參數同 SUMMARY。 */
export const RECOMMENDABLE = `
  not c.closed and c.star_count >= ${MIN_VOTES}
  and bayes_score(m.mean, c.star_sum, c.star_count) >= ${MIN_SCORE}
  and c.lat between $1::float8 - 0.02 and $1::float8 + 0.02
  and distance_m($1::float8, $2::float8, c.lat, c.lng) <= ${NEARBY_M}
  and is_open(c.id, $3::int) is not false
  and not exists (select 1 from reviews r where r.cafe_id = c.id and r.user_id = $4::bigint)`

type ListQuery = {
  lat: number; lng: number; radius: number; q?: string; price?: string; minScore?: number
  openNow?: boolean; quiet?: boolean; sockets?: boolean; wifi?: boolean; noTimeLimit?: boolean
  sort: 'distance' | 'score'; limit: number; offset: number
}

export function cafeRoutes({ app, db, now }: Ctx) {
  app.get<{ Querystring: ListQuery }>('/cafes', {
    schema: {
      querystring: {
        type: 'object',
        required: ['lat', 'lng'],
        properties: {
          ...position, ...page,
          radius: { type: 'number', minimum: 100, maximum: 20000, default: 2000 },
          q: { type: 'string', maxLength: 50 },
          price: { type: 'string', pattern: '^[1-3](,[1-3])*$' },
          minScore: { type: 'number', minimum: 1, maximum: 5 },
          openNow: { type: 'boolean' }, quiet: { type: 'boolean' }, sockets: { type: 'boolean' },
          wifi: { type: 'boolean' }, noTimeLimit: { type: 'boolean' },
          sort: { enum: ['distance', 'score'], default: 'distance' },
        },
      },
    },
  }, async (req) => {
    const f = req.query
    const args: unknown[] = [f.lat, f.lng, minuteOfWeek(now()), req.user?.id ?? null]
    const arg = (v: unknown) => `$${args.push(v)}`
    const where = [
      'not c.closed',
      // 先用緯度索引縮小範圍，再算精確距離（緯度 1 度約 111 km）
      `c.lat between $1::float8 - ${arg(f.radius)}::float8 / 110000 and $1::float8 + $${args.length}::float8 / 110000`,
      `distance_m($1::float8, $2::float8, c.lat, c.lng) <= $${args.length}::float8`,
    ]
    const q = f.q?.trim()
    if (q) {
      const like = arg(`%${q.replace(/[\\%_]/g, '\\$&')}%`)
      where.push(`(c.name ilike ${like} or c.address ilike ${like})`)
    }
    // 未知 (null) 不會通過任何一個條件
    if (f.price) where.push(`c.price_level = any(${arg(f.price.split(',').map(Number))}::int[])`)
    if (f.minScore) where.push(`c.star_count > 0 and bayes_score(m.mean, c.star_sum, c.star_count) >= ${arg(f.minScore)}::float8`)
    if (f.openNow) where.push('is_open(c.id, $3::int)')
    if (f.quiet) where.push('c.quiet')
    if (f.sockets) where.push('c.has_sockets')
    if (f.wifi) where.push('c.has_wifi')
    if (f.noTimeLimit) where.push('c.no_time_limit')
    const order = f.sort === 'score'
      ? 'bayes_score(m.mean, c.star_sum, c.star_count) desc, distance, c.id'
      : 'distance, c.id'
    const { rows } = await db.query(
      `select ${SUMMARY} ${FROM} where ${where.join(' and ')} order by ${order} limit ${arg(f.limit + 1)} offset ${arg(f.offset)}`,
      args,
    )
    return { cafes: rows.slice(0, f.limit), hasMore: rows.length > f.limit }
  })

  app.get<{ Params: { id: number }; Querystring: { lat?: number; lng?: number } }>('/cafes/:id', {
    schema: { params: idParams, querystring: { type: 'object', properties: position } },
  }, async (req) => {
    const { lat = null, lng = null } = req.query
    const { rows } = await db.query(
      `select ${SUMMARY}, c.website, c.instagram, c.closed, c.hours_text as "hoursText",
         (select json_agg(json_build_object('opens', opens, 'closes', closes) order by opens) from cafe_hours where cafe_id = c.id) as spans,
         (select coalesce(json_agg('/uploads/' || file order by created_at desc), '[]') from menu_photos where cafe_id = c.id) as "menuPhotos",
         (select coalesce(json_agg(url order by created_at desc), '[]') from cafe_links where cafe_id = c.id) as links,
         (select json_build_object('stars', stars, 'comment', comment) from reviews where cafe_id = c.id and user_id = $4::bigint) as "myReview"
       ${FROM} where c.id = $5`,
      [lat, lng, minuteOfWeek(now()), req.user?.id ?? null, req.params.id],
    )
    if (!rows[0]) throw new HttpError(404, '找不到這家店')
    const { spans, ...cafe } = rows[0] as { spans: Span[] | null }
    return { ...cafe, hours: spans && formatHours(spans) }
  })

  app.get<{ Querystring: { lat: number; lng: number } }>('/recommendations', {
    schema: { querystring: { type: 'object', required: ['lat', 'lng'], properties: position } },
  }, async (req) => {
    const { rows } = await db.query(
      `select ${SUMMARY} ${FROM} where ${RECOMMENDABLE}
       order by bayes_score(m.mean, c.star_sum, c.star_count) desc, distance limit 5`,
      [req.query.lat, req.query.lng, minuteOfWeek(now()), req.user?.id ?? null],
    )
    return { cafes: rows }
  })

  /** 手機在背景移動時呼叫。位置只用來查詢，不寫入資料庫。 */
  app.post<{ Body: { lat: number; lng: number } }>('/recommendations/claim', {
    schema: { body: { type: 'object', required: ['lat', 'lng'], properties: position } },
  }, async (req) => {
    const user = requireUser(req)
    const { rows } = await db.query(
      `with pick as (
         select c.id ${FROM} where ${RECOMMENDABLE}
           and not exists (select 1 from recommendations x where x.user_id = $4::bigint and x.cafe_id = c.id)
         order by bayes_score(m.mean, c.star_sum, c.star_count) desc,
                  distance_m($1::float8, $2::float8, c.lat, c.lng) limit 1
       ), claimed as (
         insert into recommendations (user_id, cafe_id, sent_on)
         select $4::bigint, id, ($5::timestamptz at time zone 'Asia/Taipei')::date from pick
         on conflict do nothing returning cafe_id
       )
       select ${SUMMARY} ${FROM} join claimed on claimed.cafe_id = c.id`,
      [req.body.lat, req.body.lng, minuteOfWeek(now()), user.id, now()],
    )
    return { cafe: rows[0] ?? null }
  })
}

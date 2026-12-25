import { readFileSync } from 'node:fs'
import pg from 'pg'

pg.types.setTypeParser(pg.types.builtins.INT8, Number) // id 不會超過 2^53
export type Db = pg.Pool

export const connect = (url = process.env.DATABASE_URL ?? 'postgres://paoka:paoka@localhost/paoka'): Db =>
  new pg.Pool({ connectionString: url })

export async function migrate(db: Db) {
  await db.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
}

export async function transaction<T>(db: Db, work: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await db.connect()
  try {
    await c.query('begin')
    const result = await work(c)
    await c.query('commit')
    return result
  } catch (e) {
    await c.query('rollback')
    throw e
  } finally {
    c.release()
  }
}

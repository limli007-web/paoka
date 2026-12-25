import type { FastifyInstance } from 'fastify'
import type { Db } from './db.ts'
import type { SendMail } from './mail.ts'

export type Ctx = { app: FastifyInstance; db: Db; now: () => Date; uploads: string; sendMail?: SendMail }

export class HttpError extends Error {
  statusCode: number
  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
  }
}

export const idParams = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER } },
} as const

export const position = {
  lat: { type: 'number', minimum: -90, maximum: 90 },
  lng: { type: 'number', minimum: -180, maximum: 180 },
} as const

export const page = {
  limit: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
  offset: { type: 'integer', minimum: 0, maximum: 10000, default: 0 },
} as const

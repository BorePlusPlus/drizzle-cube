/**
 * ts-rest adapter for Drizzle Cube - Minimal implementation
 */

import { Router, Request, Response } from 'express'
import type { CorsOptions } from 'cors'
import type { 
  Cube,
  SecurityContext,
  DrizzleDatabase
} from '../../server'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'

export interface TsRestAdapterOptions<TSchema extends Record<string, unknown> = Record<string, unknown>> {
  cubes: Cube[]
  drizzle: PostgresJsDatabase<TSchema> | MySql2Database<TSchema> | BetterSQLite3Database<TSchema> | DrizzleDatabase
  schema?: TSchema
  extractSecurityContext: (req: Request, res: Response) => SecurityContext | Promise<SecurityContext>
  engineType?: 'postgres' | 'mysql' | 'sqlite'
  cors?: CorsOptions
  basePath?: string
  jsonLimit?: string
}

/**
 * Create Express router for ts-rest Cube.js-compatible API - Minimal implementation
 */
export function createTsRestCubeRouter<TSchema extends Record<string, unknown> = Record<string, unknown>>(
  options: TsRestAdapterOptions<TSchema>
): Router {
  const router = Router()
  
  // Minimal implementation - validate that we received the options
  if (!options.cubes || !options.drizzle || !options.extractSecurityContext) {
    throw new Error('Missing required options')
  }
  
  // Just return an empty router for now
  return router
}
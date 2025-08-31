/**
 * ts-rest adapter for Drizzle Cube - Minimal implementation
 */

import express, { Router, Request, Response } from 'express'
import { createExpressEndpoints, initServer } from '@ts-rest/express'
import type { CorsOptions } from 'cors'
import type { 
  Cube,
  SecurityContext,
  DrizzleDatabase
} from '../../server'
import { SemanticLayerCompiler } from '../../server'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { formatCubeResponse, formatMetaResponse, formatSqlResponse } from '../utils'
import { cubeApiContract } from './contract'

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
  const { 
    cubes,
    drizzle,
    schema,
    extractSecurityContext,
    engineType
  } = options

  const router = Router()
  
  // Validate required options
  if (!cubes || !drizzle || !extractSecurityContext) {
    throw new Error('Missing required options')
  }
  
  // Add JSON body parser middleware
  router.use(express.json())
  
  // Create semantic layer and register cubes
  const semanticLayer = new SemanticLayerCompiler({
    drizzle,
    schema,
    engineType
  })
  
  // Register all provided cubes
  cubes.forEach(cube => {
    semanticLayer.registerCube(cube)
  })
  
  // Initialize ts-rest server
  const s = initServer()
  
  // Create ts-rest router with Zod validation
  const tsRestRouter = s.router(cubeApiContract, {
    executeQuery: async ({ body: query, req, res }) => {
      try {
        // Extract security context using user-provided function
        const securityContext = await extractSecurityContext(req, res)
        
        // Execute multi-cube query
        const result = await semanticLayer.executeMultiCubeQuery(query, securityContext)
        
        // Return in official Cube.js format using shared utility
        return {
          status: 200,
          body: formatCubeResponse(query, result, semanticLayer)
        }
        
      } catch (error) {
        console.error('Query execution error:', error)
        return {
          status: 500,
          body: {
            error: error instanceof Error ? error.message : 'Query execution failed'
          }
        }
      }
    },
    getMeta: async () => {
      try {
        // Get cached metadata
        const metadata = semanticLayer.getMetadata()
        
        // Return in official Cube.js format using shared utility
        return {
          status: 200,
          body: formatMetaResponse(metadata)
        }
        
      } catch (error) {
        console.error('Metadata error:', error)
        return {
          status: 500,
          body: {
            error: error instanceof Error ? error.message : 'Failed to fetch metadata'
          }
        }
      }
    },
    getSql: async ({ body: query, req, res }) => {
      try {
        // Extract security context using user-provided function
        const securityContext = await extractSecurityContext(req, res)
        
        // For SQL generation, we need at least one cube referenced
        const firstMember = query.measures?.[0] || query.dimensions?.[0]
        if (!firstMember) {
          return {
            status: 400,
            body: {
              error: 'No measures or dimensions specified'
            }
          }
        }
        
        const cubeName = firstMember.split('.')[0]
        
        // Generate SQL using the semantic layer compiler
        const sqlResult = await semanticLayer.generateSQL(cubeName, query, securityContext)
        
        // Return in Cube.js format using shared utility
        return {
          status: 200,
          body: formatSqlResponse(query, sqlResult)
        }
        
      } catch (error) {
        console.error('SQL generation error:', error)
        return {
          status: 500,
          body: {
            error: error instanceof Error ? error.message : 'SQL generation failed'
          }
        }
      }
    }
  })
  
  // Apply ts-rest router to Express router (with automatic Zod validation)
  createExpressEndpoints(cubeApiContract, tsRestRouter, router)
  
  return router
}
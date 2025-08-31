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
        
        // Get first member (validation ensures at least one exists)
        const firstMember = query.measures?.[0] || query.dimensions?.[0]!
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
  createExpressEndpoints(cubeApiContract, tsRestRouter, router, {
    requestValidationErrorHandler: (err, _req, res, _next) => {
      // Handle ts-rest validation errors - extract the actual validation error
      let validationError: unknown = err
      
      // Check if error has body property (body validation errors)
      if (err && typeof err === 'object' && 'body' in err) {
        validationError = err.body
      }
      
      // Type guard to check if it's a Zod-like validation error
      if (!validationError || typeof validationError !== 'object') {
        return res.status(400).json({
          error: 'Validation failed'
        })
      }
      
      const errorObj = validationError as Record<string, unknown>
      const issues = Array.isArray(errorObj.issues) ? errorObj.issues : []
      
      // Get the first issue for the error message
      const firstIssue = issues[0]
      if (!firstIssue || typeof firstIssue !== 'object') {
        return res.status(400).json({
          error: 'Validation failed'
        })
      }
      
      const issue = firstIssue as Record<string, unknown>
      
      // Extract path and message from the issue
      const path = Array.isArray(issue.path) ? issue.path : []
      const message = typeof issue.message === 'string' ? issue.message : 'Invalid input'
      
      // For root-level custom validation (empty query), return the message directly
      if (path.length === 0 && issue.code === 'custom') {
        return res.status(400).json({
          error: message
        })
      }
      
      // For field-level validation errors, include field context
      const fieldName = path.join('.') || 'query'
      return res.status(400).json({
        error: `Validation failed: ${fieldName} - ${message}`
      })
    }
  })
  
  return router
}
/**
 * ts-rest API contract with Zod validation - minimal implementation for current tests
 */

import { initContract } from '@ts-rest/core'
import { z } from 'zod'

const c = initContract()

/**
 * Minimal Zod schema for SemanticQuery - only what our current tests use
 * Uses superRefine for custom validation with clean error messages, then pipes to union for type semantics
 */
const BaseSemanticQuery = z
  .object({
    measures: z.array(z.string()).optional(),
    dimensions: z.array(z.string()).optional()
  })
  .superRefine((val, ctx) => {
    const hasMeasures = Array.isArray(val.measures) && val.measures.length > 0
    const hasDimensions = Array.isArray(val.dimensions) && val.dimensions.length > 0

    if (!hasMeasures && !hasDimensions) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Query must reference at least one cube",
        path: [] // root-level
      })
    }
  })

export const SemanticQuerySchema = BaseSemanticQuery.pipe(
  z.union([
    z.object({
      measures: z.array(z.string()).min(1),
      dimensions: z.array(z.string()).optional()
    }),
    z.object({
      measures: z.array(z.string()).optional(),
      dimensions: z.array(z.string()).min(1)
    })
  ])
)

/**
 * Response schema - only the parts our current tests check
 */
export const CubeResponseSchema = z.object({
  results: z.array(z.object({
    data: z.array(z.unknown()),
    annotation: z.unknown()
  })),
  pivotQuery: z.unknown()
})

/**
 * Meta response schema - only the parts our current tests check
 */
export const MetaResponseSchema = z.object({
  cubes: z.array(z.object({
    name: z.string()
  }))
})

/**
 * SQL response schema - only the parts our current tests check
 */
export const SqlResponseSchema = z.object({
  sql: z.string(),
  params: z.unknown()
})

/**
 * Query string schema that validates and transforms JSON string to SemanticQuery
 */
const QueryStringSchema = z.object({
  query: z.string()
    .transform((str, ctx) => {
      try {
        return JSON.parse(str)
      } catch (error) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Invalid JSON in query parameter"
        })
        return z.NEVER
      }
    })
    .pipe(SemanticQuerySchema)
})

/**
 * API contract for drizzle-cube - minimal for current tests
 */
export const cubeApiContract = c.router({
  executeQuery: {
    method: 'POST' as const,
    path: '/cubejs-api/v1/load',
    responses: {
      200: CubeResponseSchema,
      500: z.object({ error: z.string() })
    },
    body: SemanticQuerySchema,
    summary: 'Execute semantic query and return data'
  },
  executeQueryGet: {
    method: 'GET' as const,
    path: '/cubejs-api/v1/load',
    responses: {
      200: CubeResponseSchema,
      400: z.object({ error: z.string() }),
      500: z.object({ error: z.string() })
    },
    query: QueryStringSchema,
    summary: 'Execute semantic query via query string'
  },
  getMeta: {
    method: 'GET' as const,
    path: '/cubejs-api/v1/meta',
    responses: {
      200: MetaResponseSchema,
      500: z.object({ error: z.string() })
    },
    summary: 'Get cube metadata'
  },
  getSql: {
    method: 'POST' as const,
    path: '/cubejs-api/v1/sql',
    responses: {
      200: SqlResponseSchema,
      500: z.object({ error: z.string() })
    },
    body: SemanticQuerySchema,
    summary: 'Generate SQL without executing query'
  }
})
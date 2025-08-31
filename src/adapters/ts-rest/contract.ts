/**
 * ts-rest API contract with Zod validation - minimal implementation for current tests
 */

import { initContract } from '@ts-rest/core'
import { z } from 'zod'

const c = initContract()

/**
 * Minimal Zod schema for SemanticQuery - only what our current tests use
 */
export const SemanticQuerySchema = z.object({
  measures: z.array(z.string()).optional(),
  dimensions: z.array(z.string()).optional()
})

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
  }
})
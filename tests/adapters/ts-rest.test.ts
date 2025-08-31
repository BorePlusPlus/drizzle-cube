import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import express, { Express } from 'express'
import request from 'supertest'
import { createTsRestCubeRouter } from '../../src/adapters/ts-rest'
import { 
  createTestSemanticLayer,
  getTestSchema,
  getTestDatabaseType
} from '../helpers/test-database'
import { testSecurityContexts } from '../helpers/enhanced-test-data'
import { createTestCubesForCurrentDatabase } from '../helpers/test-cubes'

describe('ts-rest Adapter', () => {
  let app: Express
  let closeFn: (() => void) | null = null
  let semanticLayerFn
  let drizzleDb
  let dynamicEmployeesCube
  let currentSchema

  // Mock security context extractor
  const mockGetSecurityContext = async () => testSecurityContexts.org1
  
  // Helper function to create router options with correct schema and engine type
  const createRouterOptions = (customOptions = {}) => ({
    cubes: [dynamicEmployeesCube],
    drizzle: drizzleDb,
    schema: currentSchema,
    extractSecurityContext: mockGetSecurityContext,
    engineType: getTestDatabaseType() as 'postgres' | 'mysql' | 'sqlite',
    ...customOptions
  })

  beforeAll(async () => {
    const { semanticLayer, db, close } = await createTestSemanticLayer()
    closeFn = close
    semanticLayerFn = semanticLayer
    drizzleDb = db
    
    // Get the correct schema for the current database type
    const { schema } = await getTestSchema()
    currentSchema = schema
    
    // Use dynamic cube creation to ensure correct schema for current database type
    const { testEmployeesCube: dynamicCube } = await createTestCubesForCurrentDatabase()
    dynamicEmployeesCube = dynamicCube
    semanticLayerFn.registerCube(dynamicEmployeesCube)
    
    app = express()
    const cubeRouter = createTsRestCubeRouter(createRouterOptions())
    app.use('/', cubeRouter)
  })

  afterAll(() => {
    if (closeFn) {
      closeFn()
      closeFn = null
    }
  })

  it('should create cube routes', () => {
    expect(app).toBeDefined()
  })

  it('should handle POST /cubejs-api/v1/load', async () => {
    const response = await request(app)
      .post('/cubejs-api/v1/load')
      .send({
        measures: ['Employees.count'],
        dimensions: ['Employees.name']
      })
      .expect(200)
    
    const data = response.body
    expect(data.results).toBeDefined()
    expect(data.results[0].data).toBeDefined()
    expect(Array.isArray(data.results[0].data)).toBe(true)
    expect(data.results[0].annotation).toBeDefined()
    expect(data.pivotQuery).toBeDefined()
  })

  it('should handle GET /cubejs-api/v1/meta', async () => {
    const response = await request(app)
      .get('/cubejs-api/v1/meta')
      .expect(200)
    
    const data = response.body
    expect(data.cubes).toBeDefined()
    expect(Array.isArray(data.cubes)).toBe(true)
    expect(data.cubes[0].name).toBe('Employees')
  })

  it('should handle POST /cubejs-api/v1/sql', async () => {
    const response = await request(app)
      .post('/cubejs-api/v1/sql')
      .send({
        measures: ['Employees.count'],
        dimensions: ['Employees.name']
      })
      .expect(200)
    
    const data = response.body
    expect(data.sql).toBeDefined()
    expect(typeof data.sql).toBe('string')
    expect(data.params).toBeDefined()
  })

  it('should validate that queries require measures or dimensions', async () => {
    const response = await request(app)
      .post('/cubejs-api/v1/sql')
      .send({})
      .expect(400)
    
    const data = response.body
    expect(data.error).toContain('Query must reference at least one cube')
  })

  it('should validate load endpoint queries require measures or dimensions', async () => {
    const response = await request(app)
      .post('/cubejs-api/v1/load')
      .send({})
      .expect(400)
    
    const data = response.body
    expect(data.error).toContain('Query must reference at least one cube')
  })

  it('should accept queries with only measures', async () => {
    const response = await request(app)
      .post('/cubejs-api/v1/load')
      .send({
        measures: ['Employees.count']
      })
      .expect(200)
    
    const data = response.body
    expect(data.results).toBeDefined()
  })

  it('should accept queries with only dimensions', async () => {
    const response = await request(app)
      .post('/cubejs-api/v1/load')
      .send({
        dimensions: ['Employees.name']
      })
      .expect(200)
    
    const data = response.body
    expect(data.results).toBeDefined()
  })

  it('should accept queries with both measures and dimensions', async () => {
    const response = await request(app)
      .post('/cubejs-api/v1/load')
      .send({
        measures: ['Employees.count'],
        dimensions: ['Employees.name']
      })
      .expect(200)
    
    const data = response.body
    expect(data.results).toBeDefined()
  })

  it('should provide specific error for wrong data types', async () => {
    const response = await request(app)
      .post('/cubejs-api/v1/load')
      .send({
        measures: 123  // Should be array, not number
      })
      .expect(400)
    
    const data = response.body
    expect(data.error).toContain('Validation failed - measures:')
    expect(data.error).toContain('expected array, received number')
  })

  it('should provide specific error for invalid array contents', async () => {
    const response = await request(app)
      .post('/cubejs-api/v1/load')
      .send({
        measures: [123]  // Should be array of strings, not numbers
      })
      .expect(400)
    
    const data = response.body
    expect(data.error).toContain('Validation failed - measures.0:')
    expect(data.error).toContain('expected string, received number')
  })

  it('should handle GET requests with query string', async () => {
    const query = {
      measures: ['Employees.count'],
      dimensions: ['Employees.name']
    }
    
    const response = await request(app)
      .get(`/cubejs-api/v1/load?query=${encodeURIComponent(JSON.stringify(query))}`)
      .expect(200)
    
    const data = response.body
    expect(data.results).toBeDefined()
    expect(data.results[0].data).toBeDefined()
    expect(Array.isArray(data.results[0].data)).toBe(true)
    expect(data.results[0].annotation).toBeDefined()
    expect(data.pivotQuery).toBeDefined()
  })

  it('should handle invalid JSON in query string', async () => {
    const response = await request(app)
      .get('/cubejs-api/v1/load?query=invalid-json')
      .expect(400)
    
    const data = response.body
    expect(data.error).toBe('Validation failed - query: Invalid JSON in query parameter')
  })
})
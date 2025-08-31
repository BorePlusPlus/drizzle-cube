# ts-rest Validation Implementation Plan

## Overview

This document outlines the plan to introduce ts-rest with Zod validation to the drizzle-cube adapters. The goal is to implement type-safe API contracts with runtime validation across all supported frameworks while maintaining backward compatibility.

## Assessment of ts-rest + Zod for drizzle-cube

### ✅ Strengths for our use case:

1. **Type-safe contracts** - Define API contracts once, share between server and client
2. **Zod integration** - Runtime validation with compile-time type inference (Zod already in devDependencies)
3. **Framework support** - Works with Express, Fastify, and Hono (all our current adapters)
4. **Incremental adoption** - Can start with one adapter and expand
5. **RPC-like client** - Future benefit for typed client calls
6. **Contract-first approach** - Enforces consistent API design across all adapters

### 📋 Why the phased approach works:

1. **TDD implementation** ensures compatibility with existing behavior
2. **Starting with Express** gives us a proven foundation
3. **Extracting generic patterns** after implementation is the right order
4. **Incremental migration** reduces risk

## Implementation Plan

### Phase 1: Create ts-rest adapter with Express base

#### Step 1: Setup and Dependencies
- Add ts-rest dependencies (@ts-rest/core, @ts-rest/express)
- Create new adapter directory: `src/adapters/ts-rest/`

#### Step 2: Define API Contract with Zod
Create `contract.ts` with Zod schemas for:
- SemanticQuery validation (measures, dimensions, filters, etc.)
- Security context interface
- Response types (CubeResponse, MetaResponse, SqlResponse)
- Error response types

#### Step 3: TDD Implementation
For each test case from existing Express adapter tests:
1. Write failing test for ts-rest adapter
2. Implement minimal code to pass
3. Refactor for elegance
4. Get confirmation before proceeding

**Test progression:**
- Basic route creation
- POST /cubejs-api/v1/load endpoint
- GET /cubejs-api/v1/meta endpoint
- POST /cubejs-api/v1/sql endpoint
- Query validation (measures/dimensions required)
- Custom base path support
- GET query string support
- Error handling
- Filter support
- Aggregation measures

#### Step 4: Validation Benefits
Leverage Zod for:
- Query structure validation
- Filter operator validation
- Time dimension validation
- Response format validation
- Security context validation

### Phase 2: Extract Generic Patterns

#### Step 5: Create Generic Contract
- Extract contract definition to shared location
- Make it reusable across frameworks

#### Step 6: Adapter Factory Pattern
- Create factory function for different frameworks
- Share validation logic
- Maintain framework-specific handlers

### Phase 3: Migrate Other Adapters

#### Step 7: Fastify Adapter
- Use ts-rest Fastify integration
- Reuse contract and validation

#### Step 8: Hono Adapter
- Implement with ts-rest patterns
- May need custom integration

## Benefits We'll Get

1. **Compile-time + runtime safety** - Zod validates at runtime, TypeScript at compile time
2. **Single source of truth** - Contract defines API once
3. **Better error messages** - Zod provides detailed validation errors
4. **Auto-documentation potential** - Can generate OpenAPI from contract
5. **Client SDK generation** - Future typed client from same contract
6. **Reduced boilerplate** - ts-rest handles routing and validation

## API Contract Structure

The contract will define these endpoints:
- `POST /cubejs-api/v1/load` - Execute semantic queries
- `GET /cubejs-api/v1/load` - Execute queries via query string
- `POST /cubejs-api/v1/sql` - Generate SQL (dry-run)
- `GET /cubejs-api/v1/sql` - Generate SQL via query string
- `GET /cubejs-api/v1/meta` - Get cube metadata
- `POST /cubejs-api/v1/dry-run` - Validate queries without execution
- `GET /cubejs-api/v1/dry-run` - Validate queries via query string

## Zod Schema Structure

### SemanticQuery Schema
```typescript
const SemanticQuerySchema = z.object({
  measures: z.array(z.string()).optional(),
  dimensions: z.array(z.string()).optional(),
  filters: z.array(FilterSchema).optional(),
  timeDimensions: z.array(TimeDimensionSchema).optional(),
  limit: z.number().positive().optional(),
  offset: z.number().min(0).optional(),
  order: z.record(z.enum(['asc', 'desc'])).optional()
})
```

### Filter Schema
```typescript
const FilterOperatorSchema = z.enum([
  'equals', 'notEquals', 'contains', 'notContains',
  'startsWith', 'notStartsWith', 'endsWith', 'notEndsWith',
  'gt', 'gte', 'lt', 'lte', 'set', 'notSet',
  'inDateRange', 'beforeDate', 'afterDate',
  'between', 'notBetween', 'in', 'notIn',
  'like', 'notLike', 'ilike', 'regex', 'notRegex',
  'isEmpty', 'isNotEmpty'
])
```

## Alternative Considerations

While ts-rest + Zod is excellent, here are alternatives considered:
- **tRPC** - More RPC-focused, less REST-like
- **Zod + manual validation** - More work, less framework benefits
- **OpenAPI generators** - More complex, less TypeScript-native

## Implementation Notes

### TDD Approach
1. Each test from existing Express adapter will be ported to ts-rest
2. Tests must pass with identical behavior
3. Refactoring only after green tests
4. Confirmation requested before proceeding to next test

### Validation Strategy
- Use Zod for all input validation
- Maintain existing error message formats for compatibility
- Add enhanced validation error details where beneficial
- Preserve existing response formats

### Migration Strategy
- New ts-rest adapter alongside existing adapters
- No breaking changes to existing adapters
- Future: gradually migrate existing adapters to use ts-rest patterns
- Maintain export compatibility

## Success Criteria

- [ ] All existing Express adapter tests pass with ts-rest implementation
- [ ] Enhanced validation provides better error messages
- [ ] Type safety prevents runtime errors
- [ ] Performance comparable to existing adapters
- [ ] Code is more maintainable and readable
- [ ] Contract can be reused across frameworks
- [ ] Foundation for future typed client SDK

## Next Steps

1. Add dependencies and create directory structure
2. Define initial API contract with Zod schemas
3. Implement first failing test (basic route creation)
4. Begin TDD cycle for each endpoint
5. Get approval at each major milestone before proceeding

This plan ensures a methodical, safe implementation that improves the codebase while maintaining full backward compatibility.
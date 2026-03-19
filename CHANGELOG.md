# Changelog

## Review Branch: fix/lint-cleanup-and-runtime-bugs

**Date:** March 19, 2026
**Author:** Fahed Daibes

### Summary

Full lint cleanup, type safety fixes, and 3 runtime bug fixes.
37 files modified. All 430 unit tests pass. `npm run validate` passes.

---

### Lint Cleanup (207 → 0)

- 28 variable renames (`funcDef` → `functionDefine`, `funcBody` → `functionBody`, etc.)
- 51 type safety fixes (replaced `any` with `SkulptAST` and proper casts)
- 10 functions refactored to reduce cognitive complexity below 15
- Unused eslint-disable directives removed
- Import ordering fixed
- Line length violations fixed
- Functional style fixes (immutability, readonly)

### TypeScript Fixes (2 → 0)

- `record.ts`: `execLimit` type mismatch with `exactOptionalPropertyTypes`
- `trace-collector.ts`: `readonly` property mutation on step counter

### Runtime Bug Fixes (3 bugs)

**Bug 1: Missing schema defaults**

- **File:** `src/options.schema.json`
- **Issue:** Top-level option groups (`bindings`, `functions`, etc.) had no default objects
- **Effect:** `trace('x = 5')` with no options crashed: `Cannot read properties of undefined (reading 'kind')`
- **Fix:** Added default objects for all 11 top-level option groups

**Bug 2: Null args in Skulpt AST**

- **File:** `src/record/instrument/bindings.ts`
- **Issue:** `Call.args` and `Compare.comparators` can be `null` in Skulpt
- **Effect:** Classes with methods and nested function calls crashed: `Cannot read properties of null (reading 'length')`
- **Fix:** Added `Array.isArray()` guards before iterating

**Bug 3: Null body in nested structures**

- **Files:** `functions.ts`, `classes.ts`, `scopes.ts`
- **Issue:** Class method bodies and nested function bodies can be null
- **Effect:** Crashed on class definitions and nested functions
- **Fix:** Added null/array guards around `instrumentBody()` calls

### Runtime Test Results

**Test files:** `test-manual.mjs`, `test-advanced.mjs`

| Test                                           | Steps | Status        |
| ---------------------------------------------- | ----- | ------------- |
| Variable assignment (`x = 5; y = x + 1`)       | 9     | ✅            |
| Function call (`def add(a,b)`)                 | 10    | ✅            |
| For loop (`for i in range(5)`)                 | 29    | ✅            |
| Fibonacci recursion (`fibonacci(5)`)           | 79    | ✅            |
| Try/except (`1/0`)                             | 6     | ✅            |
| Class with methods (`class Dog`)               | 14    | ✅            |
| List comprehension (`[x*x for x in range(5)]`) | 4     | ✅            |
| Nested functions (`def outer: def inner`)      | 15    | ✅            |
| While loop + break                             | 33    | ✅            |
| Syntax error handling                          | -     | ✅ ParseError |
| Custom options (bindings only)                 | 10    | ✅            |
| Empty code                                     | 2     | ✅            |
| Stress test (all features combined)            | 257   | ✅            |

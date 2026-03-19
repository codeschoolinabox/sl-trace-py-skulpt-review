/**
 * @file Tests for error-handling.ts — AST instrumentation for error handling events.
 *
 * Requires Skulpt loaded globally (Sk).
 */

import { createRequire } from 'node:module';

import { beforeAll, describe, expect, it } from 'vitest';

import instrumentErrorHandling from '../error-handling.js';

const require = createRequire(import.meta.url);

beforeAll(() => {
  require('skulpt');
  Sk.configure({ __future__: Sk.python3 });
});

function parseToAst(code: string): SkulptAST {
  const cst = Sk.parse('<test>', code);
  return Sk.astFromParse(cst.cst, '<test>', cst.flags);
}

function allErrorConfig() {
  return { raise: true, try: true, except: true, finally: true, callstack: false };
}

describe('instrumentErrorHandling', () => {
  describe('try tracing', () => {
    it('injects trace at try body start', () => {
      const ast = parseToAst('try:\n    x = 5\nexcept:\n    pass\n');
      instrumentErrorHandling(ast, allErrorConfig());
      const tryNode = ast.body.find((n: any) => n instanceof Sk.astnodes.Try);
      expect(tryNode.body.length).toBeGreaterThan(1);
    });

    it('injected node calls __t__', () => {
      const ast = parseToAst('try:\n    x = 5\nexcept:\n    pass\n');
      instrumentErrorHandling(ast, allErrorConfig());
      const tryNode = ast.body.find((n: any) => n instanceof Sk.astnodes.Try);
      expect(tryNode.body[0]).toBeInstanceOf(Sk.astnodes.Expr);
      expect(tryNode.body[0].value.func.id.v).toBe('__t__');
    });

    it('does not inject when try is disabled', () => {
      const ast = parseToAst('try:\n    x = 5\nexcept:\n    pass\n');
      const config = allErrorConfig();
      config.try = false;
      instrumentErrorHandling(ast, config);
      const tryNode = ast.body.find((n: any) => n instanceof Sk.astnodes.Try);
      // Except handler still gets traced, but try body unchanged for try event
      const firstIsAssign = tryNode.body[0] instanceof Sk.astnodes.Assign;
      expect(firstIsAssign).toBe(true);
    });
  });

  describe('except tracing', () => {
    it('injects trace at except handler body start', () => {
      const ast = parseToAst('try:\n    x = 5\nexcept:\n    pass\n');
      instrumentErrorHandling(ast, allErrorConfig());
      const tryNode = ast.body.find((n: any) => n instanceof Sk.astnodes.Try);
      const handler = tryNode.handlers[0];
      expect(handler.body.length).toBeGreaterThan(1);
    });

    it('does not inject when except is disabled', () => {
      const ast = parseToAst('try:\n    x = 5\nexcept:\n    pass\n');
      const config = allErrorConfig();
      config.except = false;
      instrumentErrorHandling(ast, config);
      const tryNode = ast.body.find((n: any) => n instanceof Sk.astnodes.Try);
      const handler = tryNode.handlers[0];
      expect(handler.body).toHaveLength(1);
    });

    it('extracts exception type from typed except', () => {
      const ast = parseToAst('try:\n    x = 5\nexcept ValueError:\n    pass\n');
      instrumentErrorHandling(ast, allErrorConfig());
      const tryNode = ast.body.find((n: any) => n instanceof Sk.astnodes.Try);
      const handler = tryNode.handlers[0];
      // First node should be the trace call
      expect(handler.body[0]).toBeInstanceOf(Sk.astnodes.Expr);
    });
  });

  describe('finally tracing', () => {
    it('injects trace at finally body start', () => {
      const ast = parseToAst('try:\n    x = 5\nfinally:\n    y = 10\n');
      instrumentErrorHandling(ast, allErrorConfig());
      const tryNode = ast.body.find((n: any) => n instanceof Sk.astnodes.Try);
      expect(tryNode.finalbody.length).toBeGreaterThan(1);
    });

    it('does not inject when finally is disabled', () => {
      const ast = parseToAst('try:\n    x = 5\nfinally:\n    y = 10\n');
      const config = allErrorConfig();
      config.finally = false;
      instrumentErrorHandling(ast, config);
      const tryNode = ast.body.find((n: any) => n instanceof Sk.astnodes.Try);
      expect(tryNode.finalbody).toHaveLength(1);
    });
  });

  describe('raise tracing', () => {
    it('injects trace before raise statement', () => {
      const ast = parseToAst('raise ValueError("test")\n');
      const originalLength = ast.body.length;
      instrumentErrorHandling(ast, allErrorConfig());
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });

    it('does not inject when raise is disabled', () => {
      const ast = parseToAst('raise ValueError("test")\n');
      const originalLength = ast.body.length;
      const config = allErrorConfig();
      config.raise = false;
      instrumentErrorHandling(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('nested error handling', () => {
    it('instruments try inside function', () => {
      const ast = parseToAst('def foo():\n    try:\n        pass\n    except:\n        pass\n');
      instrumentErrorHandling(ast, allErrorConfig());
      const functionBody = ast.body[0].body;
      const tryNode = functionBody.find((n: any) => n instanceof Sk.astnodes.Try);
      expect(tryNode.body.length).toBeGreaterThan(1);
    });
  });
});

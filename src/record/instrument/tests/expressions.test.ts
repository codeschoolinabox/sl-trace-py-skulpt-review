/**
 * @file Tests for expressions.ts — AST instrumentation for expression events.
 *
 * Requires Skulpt loaded globally (Sk).
 */

import { createRequire } from 'node:module';

import { beforeAll, describe, expect, it } from 'vitest';

import instrumentExpressions from '../expressions.js';

const require = createRequire(import.meta.url);

beforeAll(() => {
  require('skulpt');
  Sk.configure({ __future__: Sk.python3 });
});

function parseToAst(code: string): SkulptAST {
  const cst = Sk.parse('<test>', code);
  return Sk.astFromParse(cst.cst, '<test>', cst.flags);
}

function allExpressionsConfig() {
  return { ternary: true, fstring: false, stringOps: false };
}

describe('instrumentExpressions', () => {
  describe('ternary expression', () => {
    it('injects trace after statement with IfExp', () => {
      const ast = parseToAst('x = 1 if True else 2\n');
      const originalLength = ast.body.length;
      instrumentExpressions(ast, allExpressionsConfig());
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });

    it('injected node calls __t__', () => {
      const ast = parseToAst('x = 1 if True else 2\n');
      instrumentExpressions(ast, allExpressionsConfig());
      const injected = ast.body[1];
      expect(injected).toBeInstanceOf(Sk.astnodes.Expr);
      expect(injected.value.func.id.v).toBe('__t__');
    });

    it('does not inject when ternary is disabled', () => {
      const ast = parseToAst('x = 1 if True else 2\n');
      const originalLength = ast.body.length;
      const config = allExpressionsConfig();
      config.ternary = false;
      instrumentExpressions(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('no matching expressions', () => {
    it('does not modify AST for plain assignment', () => {
      const ast = parseToAst('x = 5\n');
      const originalLength = ast.body.length;
      instrumentExpressions(ast, allExpressionsConfig());
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('nested expressions', () => {
    it('instruments ternary inside function', () => {
      const ast = parseToAst('def foo():\n    x = 1 if True else 2\n');
      instrumentExpressions(ast, allExpressionsConfig());
      const functionBody = ast.body[0].body;
      expect(functionBody.length).toBeGreaterThan(1);
    });
  });
});

/**
 * @file Tests for operators.ts — AST instrumentation for operator events.
 *
 * Requires Skulpt loaded globally (Sk).
 */

import { createRequire } from 'node:module';

import { beforeAll, describe, expect, it } from 'vitest';

import instrumentOperators from '../operators.js';

const require = createRequire(import.meta.url);

beforeAll(() => {
  require('skulpt');
  Sk.configure({ __future__: Sk.python3 });
});

function parseToAst(code: string): SkulptAST {
  const cst = Sk.parse('<test>', code);
  return Sk.astFromParse(cst.cst, '<test>', cst.flags);
}

function allOperatorsConfig() {
  return { arithmetic: true, comparison: true, logical: true, bitwise: false, unary: true };
}

describe('instrumentOperators', () => {
  describe('arithmetic operators', () => {
    it('injects trace after statement with BinOp', () => {
      const ast = parseToAst('x = 1 + 2\n');
      const originalLength = ast.body.length;
      instrumentOperators(ast, allOperatorsConfig());
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });

    it('does not inject when arithmetic is disabled', () => {
      const ast = parseToAst('x = 1 + 2\n');
      const originalLength = ast.body.length;
      const config = allOperatorsConfig();
      config.arithmetic = false;
      instrumentOperators(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('comparison operators', () => {
    it('injects trace after statement with Compare', () => {
      const ast = parseToAst('x = 1 < 2\n');
      const originalLength = ast.body.length;
      instrumentOperators(ast, allOperatorsConfig());
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });

    it('does not inject when comparison is disabled', () => {
      const ast = parseToAst('x = 1 < 2\n');
      const originalLength = ast.body.length;
      const config = allOperatorsConfig();
      config.comparison = false;
      instrumentOperators(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('logical operators', () => {
    it('injects trace after statement with BoolOp', () => {
      const ast = parseToAst('x = True and False\n');
      const originalLength = ast.body.length;
      instrumentOperators(ast, allOperatorsConfig());
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });
  });

  describe('unary operators', () => {
    it('injects trace after statement with UnaryOp', () => {
      const ast = parseToAst('x = -5\n');
      const originalLength = ast.body.length;
      instrumentOperators(ast, allOperatorsConfig());
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });

    it('does not inject when unary is disabled', () => {
      const ast = parseToAst('x = -5\n');
      const originalLength = ast.body.length;
      const config = allOperatorsConfig();
      config.unary = false;
      instrumentOperators(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('nested operators', () => {
    it('instruments operators inside function', () => {
      const ast = parseToAst('def foo():\n    x = 1 + 2\n');
      instrumentOperators(ast, allOperatorsConfig());
      const functionBody = ast.body[0].body;
      expect(functionBody.length).toBeGreaterThan(1);
    });
  });
});

/**
 * @file Tests for properties.ts — AST instrumentation for property/attribute events.
 *
 * Requires Skulpt loaded globally (Sk).
 */

import { createRequire } from 'node:module';

import { beforeAll, describe, expect, it } from 'vitest';

import instrumentProperties from '../properties.js';

const require = createRequire(import.meta.url);

beforeAll(() => {
  require('skulpt');
  Sk.configure({ __future__: Sk.python3 });
});

function parseToAst(code: string): SkulptAST {
  const cst = Sk.parse('<test>', code);
  return Sk.astFromParse(cst.cst, '<test>', cst.flags);
}

function allPropertiesConfig() {
  return { access: true, assign: true, delete: true, descriptors: false };
}

describe('instrumentProperties', () => {
  describe('attribute assignment', () => {
    it('injects trace after obj.attr = value', () => {
      const ast = parseToAst('obj.attr = 5\n');
      const originalLength = ast.body.length;
      instrumentProperties(ast, allPropertiesConfig());
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });

    it('does not inject when assign is disabled', () => {
      const ast = parseToAst('obj.attr = 5\n');
      const originalLength = ast.body.length;
      const config = allPropertiesConfig();
      config.assign = false;
      instrumentProperties(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('attribute deletion', () => {
    it('injects trace after del obj.attr', () => {
      const ast = parseToAst('del obj.attr\n');
      const originalLength = ast.body.length;
      instrumentProperties(ast, allPropertiesConfig());
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });

    it('does not inject when delete is disabled', () => {
      const ast = parseToAst('del obj.attr\n');
      const originalLength = ast.body.length;
      const config = allPropertiesConfig();
      config.delete = false;
      instrumentProperties(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('attribute access in expressions', () => {
    it('injects trace for method call expression', () => {
      const ast = parseToAst('obj.method()\n');
      const originalLength = ast.body.length;
      instrumentProperties(ast, allPropertiesConfig());
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });

    it('does not inject when access is disabled', () => {
      const ast = parseToAst('obj.method()\n');
      const originalLength = ast.body.length;
      const config = allPropertiesConfig();
      config.access = false;
      instrumentProperties(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('nested properties', () => {
    it('instruments property access inside function', () => {
      const ast = parseToAst('def foo():\n    obj.attr = 5\n');
      instrumentProperties(ast, allPropertiesConfig());
      const functionBody = ast.body[0].body;
      expect(functionBody.length).toBeGreaterThan(1);
    });
  });
});

/**
 * @file Tests for imports.ts — AST instrumentation for import events.
 *
 * Requires Skulpt loaded globally (Sk).
 */

import { createRequire } from 'node:module';

import { beforeAll, describe, expect, it } from 'vitest';

import instrumentImports from '../imports.js';

const require = createRequire(import.meta.url);

beforeAll(() => {
  require('skulpt');
  Sk.configure({ __future__: Sk.python3 });
});

function parseToAst(code: string): SkulptAST {
  const cst = Sk.parse('<test>', code);
  return Sk.astFromParse(cst.cst, '<test>', cst.flags);
}

function allImportsConfig() {
  return { import: true, fromImport: true, importAs: false };
}

describe('instrumentImports', () => {
  describe('import tracing', () => {
    it('injects a trace call after import statement', () => {
      const ast = parseToAst('import os\n');
      const originalLength = ast.body.length;
      instrumentImports(ast, allImportsConfig());
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });

    it('injected node calls __t__', () => {
      const ast = parseToAst('import os\n');
      instrumentImports(ast, allImportsConfig());
      const injected = ast.body[1];
      expect(injected).toBeInstanceOf(Sk.astnodes.Expr);
      expect(injected.value.func.id.v).toBe('__t__');
    });

    it('does not inject when import is disabled', () => {
      const ast = parseToAst('import os\n');
      const originalLength = ast.body.length;
      const config = allImportsConfig();
      config.import = false;
      instrumentImports(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('from-import tracing', () => {
    it('injects a trace call after from-import statement', () => {
      const ast = parseToAst('from os import path\n');
      const originalLength = ast.body.length;
      instrumentImports(ast, allImportsConfig());
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });

    it('does not inject when fromImport is disabled', () => {
      const ast = parseToAst('from os import path\n');
      const originalLength = ast.body.length;
      const config = allImportsConfig();
      config.fromImport = false;
      instrumentImports(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('nested imports', () => {
    it('instruments import inside function', () => {
      const ast = parseToAst('def foo():\n    import os\n');
      instrumentImports(ast, allImportsConfig());
      const functionBody = ast.body[0].body;
      expect(functionBody.length).toBeGreaterThan(1);
    });
  });
});

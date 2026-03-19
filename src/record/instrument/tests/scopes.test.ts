/**
 * @file Tests for scopes.ts — AST instrumentation for scope enter/exit events.
 *
 * Requires Skulpt loaded globally (Sk).
 */

import { createRequire } from 'node:module';

import { beforeAll, describe, expect, it } from 'vitest';

import instrumentScopes from '../scopes.js';

const require = createRequire(import.meta.url);

beforeAll(() => {
  require('skulpt');
  Sk.configure({ __future__: Sk.python3 });
});

function parseToAst(code: string): SkulptAST {
  const cst = Sk.parse('<test>', code);
  return Sk.astFromParse(cst.cst, '<test>', cst.flags);
}

function allScopesConfig() {
  return {
    kind: { module: true, function: true, class: true, comprehension: false },
    events: { enter: true, exit: true },
  };
}

describe('instrumentScopes', () => {
  describe('module scope', () => {
    it('injects enter trace at module body start', () => {
      const ast = parseToAst('x = 5\n');
      const originalLength = ast.body.length;
      instrumentScopes(ast, allScopesConfig());
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });

    it('injects exit trace at module body end', () => {
      const ast = parseToAst('x = 5\n');
      instrumentScopes(ast, allScopesConfig());
      const lastNode = ast.body.at(-1);
      expect(lastNode).toBeInstanceOf(Sk.astnodes.Expr);
      expect(lastNode.value.func.id.v).toBe('__t__');
    });

    it('does not inject module traces when module kind is disabled', () => {
      const ast = parseToAst('x = 5\n');
      const originalLength = ast.body.length;
      const config = allScopesConfig();
      config.kind.module = false;
      instrumentScopes(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('function scope', () => {
    it('injects enter trace at function body start', () => {
      const ast = parseToAst('def foo():\n    pass\n');
      instrumentScopes(ast, allScopesConfig());
      const functionBody = ast.body.find((n: any) => n instanceof Sk.astnodes.FunctionDef).body;
      expect(functionBody.length).toBeGreaterThan(1);
    });

    it('injects exit trace at function body end', () => {
      const ast = parseToAst('def foo():\n    pass\n');
      instrumentScopes(ast, allScopesConfig());
      const functionBody = ast.body.find((n: any) => n instanceof Sk.astnodes.FunctionDef).body;
      const lastNode = functionBody.at(-1);
      expect(lastNode).toBeInstanceOf(Sk.astnodes.Expr);
      expect(lastNode.value.func.id.v).toBe('__t__');
    });

    it('does not inject function traces when function kind is disabled', () => {
      const ast = parseToAst('def foo():\n    pass\n');
      const config = allScopesConfig();
      config.kind.function = false;
      config.kind.module = false;
      instrumentScopes(ast, config);
      const functionBody = ast.body[0].body;
      expect(functionBody).toHaveLength(1);
    });
  });

  describe('class scope', () => {
    it('injects enter trace at class body start', () => {
      const ast = parseToAst('class Foo:\n    x = 5\n');
      instrumentScopes(ast, allScopesConfig());
      const classBody = ast.body.find((n: any) => n instanceof Sk.astnodes.ClassDef).body;
      expect(classBody.length).toBeGreaterThan(1);
    });

    it('does not inject class traces when class kind is disabled', () => {
      const ast = parseToAst('class Foo:\n    x = 5\n');
      const config = allScopesConfig();
      config.kind.class = false;
      config.kind.module = false;
      instrumentScopes(ast, config);
      const classBody = ast.body[0].body;
      expect(classBody).toHaveLength(1);
    });
  });

  describe('event filtering', () => {
    it('does not inject enter when enter event is disabled', () => {
      const ast = parseToAst('x = 5\n');
      const config = allScopesConfig();
      config.events.enter = false;
      const originalLength = ast.body.length;
      instrumentScopes(ast, config);
      // Only exit trace added (1 new node)
      expect(ast.body).toHaveLength(originalLength + 1);
    });

    it('does not inject exit when exit event is disabled', () => {
      const ast = parseToAst('x = 5\n');
      const config = allScopesConfig();
      config.events.exit = false;
      const originalLength = ast.body.length;
      instrumentScopes(ast, config);
      // Only enter trace added (1 new node)
      expect(ast.body).toHaveLength(originalLength + 1);
    });
  });

  describe('nested scopes', () => {
    it('instruments function inside class', () => {
      const ast = parseToAst('class Foo:\n    def bar(self):\n        pass\n');
      instrumentScopes(ast, allScopesConfig());
      const classBody = ast.body.find((n: any) => n instanceof Sk.astnodes.ClassDef).body;
      const methodBody = classBody.find((n: any) => n instanceof Sk.astnodes.FunctionDef).body;
      // Method should have enter + pass + exit
      expect(methodBody.length).toBeGreaterThan(1);
    });
  });
});

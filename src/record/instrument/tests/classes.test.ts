/**
 * @file Tests for classes.ts — AST instrumentation for class events.
 *
 * Requires Skulpt loaded globally (Sk).
 */

import { createRequire } from 'node:module';

import { beforeAll, describe, expect, it } from 'vitest';

import instrumentClasses from '../classes.js';

const require = createRequire(import.meta.url);

beforeAll(() => {
  require('skulpt');
  Sk.configure({ __future__: Sk.python3 });
});

function parseToAst(code: string): SkulptAST {
  const cst = Sk.parse('<test>', code);
  return Sk.astFromParse(cst.cst, '<test>', cst.flags);
}

function definitionConfig() {
  return {
    definition: true,
    inheritance: false,
    instantiation: false,
    decorator: false,
    methodResolution: false,
  };
}

describe('instrumentClasses', () => {
  describe('class definition tracing', () => {
    it('injects a trace call after class definition', () => {
      const ast = parseToAst('class Foo:\n    pass\n');
      const originalLength = ast.body.length;
      instrumentClasses(ast, definitionConfig());
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });

    it('injected node calls __t__ with category "class"', () => {
      const ast = parseToAst('class Foo:\n    pass\n');
      instrumentClasses(ast, definitionConfig());
      const injected = ast.body[1];
      expect(injected).toBeInstanceOf(Sk.astnodes.Expr);
      expect(injected.value.func.id.v).toBe('__t__');
    });

    it('does not inject when definition is disabled', () => {
      const ast = parseToAst('class Foo:\n    pass\n');
      const originalLength = ast.body.length;
      const config = definitionConfig();
      config.definition = false;
      instrumentClasses(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('multiple classes', () => {
    it('traces all class definitions', () => {
      const ast = parseToAst('class Foo:\n    pass\nclass Bar:\n    pass\n');
      instrumentClasses(ast, definitionConfig());
      // 2 classes + 2 traces = 4
      expect(ast.body).toHaveLength(4);
    });
  });

  describe('nested classes', () => {
    it('instruments class inside function', () => {
      const ast = parseToAst('def foo():\n    class Inner:\n        pass\n');
      instrumentClasses(ast, definitionConfig());
      const functionBody = ast.body[0].body;
      expect(functionBody.length).toBeGreaterThan(1);
    });

    it('instruments class inside class', () => {
      const ast = parseToAst('class Outer:\n    class Inner:\n        pass\n');
      instrumentClasses(ast, definitionConfig());
      const outerBody = ast.body.find((n: any) => n instanceof Sk.astnodes.ClassDef).body;
      expect(outerBody.length).toBeGreaterThan(1);
    });
  });
});

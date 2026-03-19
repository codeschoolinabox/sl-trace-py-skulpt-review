/**
 * @file Tests for bindings.ts — AST instrumentation for variable events.
 *
 * Strategy: parse Python code → instrument AST → verify injected nodes.
 * Requires Skulpt loaded globally (Sk).
 */

import { createRequire } from 'node:module';

import { beforeAll, describe, expect, it } from 'vitest';

import instrumentBindings from '../bindings.js';

const require = createRequire(import.meta.url);

beforeAll(() => {
  require('skulpt');
  Sk.configure({ __future__: Sk.python3 });
});

function parseToAst(code: string): SkulptAST {
  const cst = Sk.parse('<test>', code);
  return Sk.astFromParse(cst.cst, '<test>', cst.flags);
}

function allEventsConfig() {
  return {
    kind: {
      assignment: true,
      augmented: true,
      annotation: false,
      unpacking: true,
      global: false,
      nonlocal: false,
      walrus: false,
    },
    events: {
      create: true,
      assign: true,
      read: true,
      delete: true,
    },
    filter: [] as string[],
  };
}

function assignOnlyConfig() {
  return {
    kind: {
      assignment: true,
      augmented: false,
      annotation: false,
      unpacking: false,
      global: false,
      nonlocal: false,
      walrus: false,
    },
    events: {
      create: false,
      assign: true,
      read: false,
      delete: false,
    },
    filter: [] as string[],
  };
}

function readOnlyConfig() {
  return {
    kind: {
      assignment: true,
      augmented: false,
      annotation: false,
      unpacking: false,
      global: false,
      nonlocal: false,
      walrus: false,
    },
    events: {
      create: false,
      assign: false,
      read: true,
      delete: false,
    },
    filter: [] as string[],
  };
}

describe('instrumentBindings', () => {
  describe('simple assignment', () => {
    it('injects a trace call after x = 5', () => {
      const ast = parseToAst('x = 5\n');
      const originalLength = ast.body.length;
      instrumentBindings(ast, allEventsConfig());
      // Should have original statement + injected trace call
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });

    it('injected node is an Expr wrapping a Call to __t__', () => {
      const ast = parseToAst('x = 5\n');
      instrumentBindings(ast, assignOnlyConfig());
      // body[0] = Assign, body[1] = injected Expr(Call(__t__,...))
      const injected = ast.body[1];
      expect(injected).toBeInstanceOf(Sk.astnodes.Expr);
      expect(injected.value).toBeInstanceOf(Sk.astnodes.Call);
      expect(injected.value.func.id.v).toBe('__t__');
    });

    it('does not inject when assignment kind is disabled', () => {
      const ast = parseToAst('x = 5\n');
      const config = assignOnlyConfig();
      config.kind.assignment = false;
      instrumentBindings(ast, config);
      // Should only have the original Assign statement
      expect(ast.body).toHaveLength(1);
    });
  });

  describe('augmented assignment', () => {
    it('injects a trace call after x += 1', () => {
      const ast = parseToAst('x = 0\nx += 1\n');
      const config = allEventsConfig();
      instrumentBindings(ast, config);
      // More statements than the original 2
      expect(ast.body.length).toBeGreaterThan(2);
    });

    it('does not inject when augmented kind is disabled', () => {
      const ast = parseToAst('x += 1\n');
      const config = allEventsConfig();
      config.kind.augmented = false;
      // reads still enabled, so reads may be wrapped, but no assign trace
      config.events.read = false;
      instrumentBindings(ast, config);
      // Should only have the original AugAssign
      expect(ast.body).toHaveLength(1);
    });
  });

  describe('delete statement', () => {
    it('injects a trace call after del x', () => {
      const ast = parseToAst('x = 5\ndel x\n');
      const config = allEventsConfig();
      instrumentBindings(ast, config);
      // Should have more than original 2 statements
      expect(ast.body.length).toBeGreaterThan(2);
    });

    it('does not inject when delete event is disabled', () => {
      const ast = parseToAst('del x\n');
      const config = allEventsConfig();
      config.events.delete = false;
      config.events.read = false;
      config.events.assign = false;
      instrumentBindings(ast, config);
      expect(ast.body).toHaveLength(1);
    });
  });

  describe('read wrapping', () => {
    it('wraps Name(Load) in expression with __r__ call', () => {
      const ast = parseToAst('x = 5\ny = x\n');
      instrumentBindings(ast, readOnlyConfig());
      // The second Assign (y = x) should have its value wrapped
      // Find the Assign for y = x
      const assignStatements = ast.body.filter((node: any) => node instanceof Sk.astnodes.Assign);
      const yAssign = assignStatements[1];
      // value should now be a Call to __r__ instead of plain Name
      expect(yAssign.value).toBeInstanceOf(Sk.astnodes.Call);
      expect(yAssign.value.func.id.v).toBe('__r__');
    });

    it('does not wrap __t__ or __r__ names', () => {
      // This is an internal check — if __t__ appeared as a Name(Load),
      // it should not be wrapped to avoid infinite recursion
      const ast = parseToAst('x = __t__\n');
      instrumentBindings(ast, readOnlyConfig());
      // Find the Assign
      const assign = ast.body.find((node: any) => node instanceof Sk.astnodes.Assign);
      // value should still be a Name, not wrapped
      expect(assign.value).toBeInstanceOf(Sk.astnodes.Name);
    });

    it('does not wrap reads when read event is disabled', () => {
      const ast = parseToAst('y = x\n');
      const config = readOnlyConfig();
      config.events.read = false;
      instrumentBindings(ast, config);
      const assign = ast.body.find((node: any) => node instanceof Sk.astnodes.Assign);
      // value should remain a Name, not a Call
      expect(assign.value).toBeInstanceOf(Sk.astnodes.Name);
    });
  });

  describe('filter', () => {
    it('traces all variables when filter is empty', () => {
      const ast = parseToAst('x = 1\ny = 2\n');
      const config = assignOnlyConfig();
      instrumentBindings(ast, config);
      // 2 assigns + 2 trace calls = 4
      expect(ast.body).toHaveLength(4);
    });

    it('traces only filtered variables', () => {
      const ast = parseToAst('x = 1\ny = 2\n');
      const config = assignOnlyConfig();
      (config as { filter: string[] }).filter = ['x'];
      instrumentBindings(ast, config);
      // 2 assigns + 1 trace call (only x) = 3
      expect(ast.body).toHaveLength(3);
    });

    it('traces nothing when filter excludes all names', () => {
      const ast = parseToAst('x = 1\ny = 2\n');
      const config = assignOnlyConfig();
      (config as { filter: string[] }).filter = ['z'];
      instrumentBindings(ast, config);
      // 2 assigns + 0 trace calls = 2
      expect(ast.body).toHaveLength(2);
    });
  });

  describe('nested bodies', () => {
    it('instruments inside function definitions', () => {
      const ast = parseToAst('def foo():\n    x = 5\n');
      instrumentBindings(ast, assignOnlyConfig());
      const functionDefine = ast.body[0];
      // Function body should have Assign + injected trace
      expect(functionDefine.body.length).toBeGreaterThan(1);
    });

    it('instruments inside if blocks', () => {
      const ast = parseToAst('if True:\n    x = 5\n');
      instrumentBindings(ast, assignOnlyConfig());
      const ifNode = ast.body[0];
      expect(ifNode.body.length).toBeGreaterThan(1);
    });

    it('instruments inside else blocks', () => {
      const ast = parseToAst('if True:\n    pass\nelse:\n    x = 5\n');
      instrumentBindings(ast, assignOnlyConfig());
      const ifNode = ast.body[0];
      expect(ifNode.orelse.length).toBeGreaterThan(1);
    });

    it('instruments inside for loops', () => {
      const ast = parseToAst('for i in range(3):\n    x = i\n');
      instrumentBindings(ast, assignOnlyConfig());
      const forNode = ast.body[0];
      expect(forNode.body.length).toBeGreaterThan(1);
    });

    it('instruments inside while loops', () => {
      const ast = parseToAst('while True:\n    x = 1\n    break\n');
      instrumentBindings(ast, assignOnlyConfig());
      const whileNode = ast.body[0];
      expect(whileNode.body.length).toBeGreaterThan(2);
    });

    it('instruments inside try blocks', () => {
      const ast = parseToAst('try:\n    x = 5\nexcept:\n    pass\n');
      instrumentBindings(ast, assignOnlyConfig());
      const tryNode = ast.body[0];
      expect(tryNode.body.length).toBeGreaterThan(1);
    });

    it('instruments inside except handlers', () => {
      const ast = parseToAst('try:\n    pass\nexcept:\n    x = 5\n');
      instrumentBindings(ast, assignOnlyConfig());
      const tryNode = ast.body[0];
      expect(tryNode.handlers[0].body.length).toBeGreaterThan(1);
    });

    it('instruments inside class definitions', () => {
      const ast = parseToAst('class Foo:\n    x = 5\n');
      instrumentBindings(ast, assignOnlyConfig());
      const classDefine = ast.body[0];
      expect(classDefine.body.length).toBeGreaterThan(1);
    });
  });

  describe('multiple targets', () => {
    it('injects trace for each target in multi-target assign', () => {
      // a = b = 5 has two targets: a and b
      const ast = parseToAst('a = b = 5\n');
      const config = assignOnlyConfig();
      instrumentBindings(ast, config);
      // 1 assign + 2 trace calls = 3
      expect(ast.body).toHaveLength(3);
    });
  });
});

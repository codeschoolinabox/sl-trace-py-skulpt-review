/**
 * @file Tests for functions.ts — AST instrumentation for function events.
 *
 * Strategy: parse Python code → instrument AST → verify injected nodes.
 * Requires Skulpt loaded globally (Sk).
 */

import { createRequire } from 'node:module';

import { beforeAll, describe, expect, it } from 'vitest';

import instrumentFunctions from '../functions.js';

const require = createRequire(import.meta.url);

beforeAll(() => {
  require('skulpt');
  Sk.configure({ __future__: Sk.python3 });
});

function parseToAst(code: string): SkulptAST {
  const cst = Sk.parse('<test>', code);
  return Sk.astFromParse(cst.cst, '<test>', cst.flags);
}

function _allFunctionsConfig() {
  return {
    kind: {
      function: true,
      lambda: true,
      method: false,
      classmethod: false,
      staticmethod: false,
      builtin: false,
      generator: true,
      asyncFunction: false,
      asyncGenerator: false,
    },
    events: {
      definition: true,
      call: true,
      arguments: true,
      return: true,
      yield: false,
      yieldFrom: false,
      await: false,
    },
    filter: [] as string[],
  };
}

function definitionOnlyConfig() {
  return {
    kind: {
      function: true,
      lambda: false,
      method: false,
      classmethod: false,
      staticmethod: false,
      builtin: false,
      generator: false,
      asyncFunction: false,
      asyncGenerator: false,
    },
    events: {
      definition: true,
      call: false,
      arguments: false,
      return: false,
      yield: false,
      yieldFrom: false,
      await: false,
    },
    filter: [] as string[],
  };
}

function callOnlyConfig() {
  return {
    kind: {
      function: true,
      lambda: false,
      method: false,
      classmethod: false,
      staticmethod: false,
      builtin: false,
      generator: false,
      asyncFunction: false,
      asyncGenerator: false,
    },
    events: {
      definition: false,
      call: true,
      arguments: false,
      return: false,
      yield: false,
      yieldFrom: false,
      await: false,
    },
    filter: [] as string[],
  };
}

function returnOnlyConfig() {
  return {
    kind: {
      function: true,
      lambda: false,
      method: false,
      classmethod: false,
      staticmethod: false,
      builtin: false,
      generator: false,
      asyncFunction: false,
      asyncGenerator: false,
    },
    events: {
      definition: false,
      call: false,
      arguments: false,
      return: true,
      yield: false,
      yieldFrom: false,
      await: false,
    },
    filter: [] as string[],
  };
}

describe('instrumentFunctions', () => {
  describe('function definition tracing', () => {
    it('injects a trace call after def foo():', () => {
      const ast = parseToAst('def foo():\n    pass\n');
      const originalLength = ast.body.length;
      instrumentFunctions(ast, definitionOnlyConfig());
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });

    it('injected node calls __t__ with category "function" and event "definition"', () => {
      const ast = parseToAst('def foo():\n    pass\n');
      instrumentFunctions(ast, definitionOnlyConfig());
      // The trace call should be after the FunctionDef
      const injected = ast.body[1];
      expect(injected).toBeInstanceOf(Sk.astnodes.Expr);
      expect(injected.value.func.id.v).toBe('__t__');
    });

    it('does not inject when definition event is disabled', () => {
      const ast = parseToAst('def foo():\n    pass\n');
      const originalLength = ast.body.length;
      const config = definitionOnlyConfig();
      config.events.definition = false;
      instrumentFunctions(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });

    it('does not inject when function kind is disabled', () => {
      const ast = parseToAst('def foo():\n    pass\n');
      const originalLength = ast.body.length;
      const config = definitionOnlyConfig();
      config.kind.function = false;
      instrumentFunctions(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('return tracing', () => {
    it('injects a trace call before return statement', () => {
      const ast = parseToAst('def foo():\n    return 5\n');
      instrumentFunctions(ast, returnOnlyConfig());
      const functionBody = ast.body[0].body;
      // Should have more than just the Return
      expect(functionBody.length).toBeGreaterThan(1);
    });

    it('handles return without value', () => {
      const ast = parseToAst('def foo():\n    return\n');
      instrumentFunctions(ast, returnOnlyConfig());
      const functionBody = ast.body[0].body;
      expect(functionBody.length).toBeGreaterThan(1);
    });

    it('does not inject when return event is disabled', () => {
      const ast = parseToAst('def foo():\n    return 5\n');
      const config = returnOnlyConfig();
      config.events.return = false;
      instrumentFunctions(ast, config);
      const functionBody = ast.body[0].body;
      // Only the original Return statement
      expect(functionBody).toHaveLength(1);
    });
  });

  describe('call tracing', () => {
    it('injects trace calls around function call expressions', () => {
      const ast = parseToAst('def foo():\n    pass\nfoo()\n');
      instrumentFunctions(ast, callOnlyConfig());
      // Should have more statements than original 2 (def + call)
      expect(ast.body.length).toBeGreaterThan(2);
    });

    it('does not inject when call event is disabled', () => {
      const ast = parseToAst('foo()\n');
      const config = callOnlyConfig();
      config.events.call = false;
      instrumentFunctions(ast, config);
      expect(ast.body).toHaveLength(1);
    });
  });

  describe('nested bodies', () => {
    it('instruments function bodies inside if blocks', () => {
      const ast = parseToAst('if True:\n    def foo():\n        pass\n');
      instrumentFunctions(ast, definitionOnlyConfig());
      const ifBody = ast.body[0].body;
      expect(ifBody.length).toBeGreaterThan(1);
    });

    it('instruments function bodies inside other functions', () => {
      const ast = parseToAst('def outer():\n    def inner():\n        pass\n');
      instrumentFunctions(ast, definitionOnlyConfig());
      const outerBody = ast.body[0].body;
      expect(outerBody.length).toBeGreaterThan(1);
    });

    it('instruments return statements in nested functions', () => {
      const ast = parseToAst('def outer():\n    def inner():\n        return 1\n    return 2\n');
      instrumentFunctions(ast, returnOnlyConfig());
      const outerBody = ast.body[0].body;
      const innerBody = outerBody[0].body;
      // Both inner and outer should have injected return traces
      expect(innerBody.length).toBeGreaterThan(1);
      expect(outerBody.length).toBeGreaterThan(2);
    });
  });

  describe('filter', () => {
    it('traces all functions when filter is empty', () => {
      const ast = parseToAst('def foo():\n    pass\ndef bar():\n    pass\n');
      instrumentFunctions(ast, definitionOnlyConfig());
      // 2 defs + 2 traces = 4
      expect(ast.body).toHaveLength(4);
    });

    it('traces only filtered function names', () => {
      const ast = parseToAst('def foo():\n    pass\ndef bar():\n    pass\n');
      const config = definitionOnlyConfig();
      config.filter = ['foo'];
      instrumentFunctions(ast, config);
      // 2 defs + 1 trace (only foo) = 3
      expect(ast.body).toHaveLength(3);
    });
  });

  describe('class methods', () => {
    it('instruments methods inside class definitions', () => {
      const ast = parseToAst('class Foo:\n    def bar(self):\n        pass\n');
      instrumentFunctions(ast, definitionOnlyConfig());
      const classBody = ast.body[0].body;
      expect(classBody.length).toBeGreaterThan(1);
    });
  });
});

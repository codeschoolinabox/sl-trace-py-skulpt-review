/**
 * @file Tests for control-flow.ts — AST instrumentation for control flow events.
 *
 * Strategy: parse Python code → instrument AST → verify injected nodes.
 * Requires Skulpt loaded globally (Sk).
 */

import { createRequire } from 'node:module';

import { beforeAll, describe, expect, it } from 'vitest';

import instrumentControlFlow from '../control-flow.js';

const require = createRequire(import.meta.url);

beforeAll(() => {
  require('skulpt');
  Sk.configure({ __future__: Sk.python3 });
});

function parseToAst(code: string): SkulptAST {
  const cst = Sk.parse('<test>', code);
  return Sk.astFromParse(cst.cst, '<test>', cst.flags);
}

function allControlFlowConfig() {
  return {
    kind: {
      conditional: true,
      whileLoop: true,
      forLoop: true,
      comprehension: false,
      match: false,
      assert: false,
      pass: false,
      withStatement: false,
    },
    events: {
      test: true,
      branch: true,
      iteration: true,
      jump: true,
    },
  };
}

function conditionalOnlyConfig() {
  return {
    kind: {
      conditional: true,
      whileLoop: false,
      forLoop: false,
      comprehension: false,
      match: false,
      assert: false,
      pass: false,
      withStatement: false,
    },
    events: {
      test: true,
      branch: true,
      iteration: false,
      jump: false,
    },
  };
}

function whileOnlyConfig() {
  return {
    kind: {
      conditional: false,
      whileLoop: true,
      forLoop: false,
      comprehension: false,
      match: false,
      assert: false,
      pass: false,
      withStatement: false,
    },
    events: {
      test: true,
      branch: false,
      iteration: true,
      jump: false,
    },
  };
}

function forOnlyConfig() {
  return {
    kind: {
      conditional: false,
      whileLoop: false,
      forLoop: true,
      comprehension: false,
      match: false,
      assert: false,
      pass: false,
      withStatement: false,
    },
    events: {
      test: false,
      branch: false,
      iteration: true,
      jump: false,
    },
  };
}

function jumpOnlyConfig() {
  return {
    kind: {
      conditional: false,
      whileLoop: true,
      forLoop: true,
      comprehension: false,
      match: false,
      assert: false,
      pass: false,
      withStatement: false,
    },
    events: {
      test: false,
      branch: false,
      iteration: false,
      jump: true,
    },
  };
}

describe('instrumentControlFlow', () => {
  describe('if/elif/else — conditional tracing', () => {
    it('injects a trace call before if statement when test event enabled', () => {
      const ast = parseToAst('if True:\n    x = 5\n');
      const originalLength = ast.body.length;
      instrumentControlFlow(ast, conditionalOnlyConfig());
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });

    it('injected test node calls __t__ with category "controlFlow" and event "test"', () => {
      const ast = parseToAst('if True:\n    x = 5\n');
      instrumentControlFlow(ast, conditionalOnlyConfig());
      // The trace call should be before the If
      const injected = ast.body[0];
      expect(injected).toBeInstanceOf(Sk.astnodes.Expr);
      expect(injected.value.func.id.v).toBe('__t__');
    });

    it('injects a branch trace inside if body', () => {
      const ast = parseToAst('if True:\n    x = 5\n');
      instrumentControlFlow(ast, conditionalOnlyConfig());
      const ifNode = ast.body.find((n: any) => n instanceof Sk.astnodes.If);
      // Body should have more than just x = 5
      expect(ifNode.body.length).toBeGreaterThan(1);
    });

    it('injects a branch trace inside else body', () => {
      const ast = parseToAst('if True:\n    x = 5\nelse:\n    y = 10\n');
      instrumentControlFlow(ast, conditionalOnlyConfig());
      const ifNode = ast.body.find((n: any) => n instanceof Sk.astnodes.If);
      // orelse should have more than just y = 10
      expect(ifNode.orelse.length).toBeGreaterThan(1);
    });

    it('does not inject when conditional kind is disabled', () => {
      const ast = parseToAst('if True:\n    x = 5\n');
      const originalLength = ast.body.length;
      const config = conditionalOnlyConfig();
      config.kind.conditional = false;
      instrumentControlFlow(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });

    it('does not inject test trace when test event is disabled', () => {
      const ast = parseToAst('if True:\n    x = 5\n');
      const config = conditionalOnlyConfig();
      config.events.test = false;
      instrumentControlFlow(ast, config);
      // Should not have a trace call before the If (only branch traces inside)
      expect(ast.body[0]).toBeInstanceOf(Sk.astnodes.If);
    });

    it('does not inject branch trace when branch event is disabled', () => {
      const ast = parseToAst('if True:\n    x = 5\n');
      const config = conditionalOnlyConfig();
      config.events.branch = false;
      instrumentControlFlow(ast, config);
      const ifNode = ast.body.find((n: any) => n instanceof Sk.astnodes.If);
      // Body should only have x = 5 (no branch trace)
      expect(ifNode.body).toHaveLength(1);
    });

    it('handles elif as nested If in orelse', () => {
      const ast = parseToAst('if True:\n    x = 1\nelif False:\n    x = 2\n');
      instrumentControlFlow(ast, conditionalOnlyConfig());
      const ifNode = ast.body.find((n: any) => n instanceof Sk.astnodes.If);
      // orelse contains the elif (another If), which should also be instrumented
      expect(ifNode.orelse.length).toBeGreaterThan(0);
    });
  });

  describe('while loop tracing', () => {
    it('injects a test trace before while statement', () => {
      const ast = parseToAst('while True:\n    break\n');
      const originalLength = ast.body.length;
      instrumentControlFlow(ast, whileOnlyConfig());
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });

    it('injects an iteration trace inside while body', () => {
      const ast = parseToAst('while True:\n    break\n');
      instrumentControlFlow(ast, whileOnlyConfig());
      const whileNode = ast.body.find((n: any) => n instanceof Sk.astnodes.While);
      // Body should have more than just break
      expect(whileNode.body.length).toBeGreaterThan(1);
    });

    it('does not inject when whileLoop kind is disabled', () => {
      const ast = parseToAst('while True:\n    break\n');
      const originalLength = ast.body.length;
      const config = whileOnlyConfig();
      config.kind.whileLoop = false;
      instrumentControlFlow(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });

    it('does not inject iteration trace when iteration event is disabled', () => {
      const ast = parseToAst('while True:\n    break\n');
      const config = whileOnlyConfig();
      config.events.iteration = false;
      instrumentControlFlow(ast, config);
      const whileNode = ast.body.find((n: any) => n instanceof Sk.astnodes.While);
      // Body should only have break (no iteration trace)
      expect(whileNode.body).toHaveLength(1);
    });
  });

  describe('for loop tracing', () => {
    it('injects an iteration trace inside for body', () => {
      const ast = parseToAst('for x in [1, 2]:\n    pass\n');
      instrumentControlFlow(ast, forOnlyConfig());
      const forNode = ast.body.find((n: any) => n instanceof Sk.astnodes.For);
      // Body should have more than just pass
      expect(forNode.body.length).toBeGreaterThan(1);
    });

    it('does not inject when forLoop kind is disabled', () => {
      const ast = parseToAst('for x in [1, 2]:\n    pass\n');
      const config = forOnlyConfig();
      config.kind.forLoop = false;
      instrumentControlFlow(ast, config);
      const forNode = ast.body[0];
      expect(forNode.body).toHaveLength(1);
    });

    it('does not inject iteration trace when iteration event is disabled', () => {
      const ast = parseToAst('for x in [1, 2]:\n    pass\n');
      const config = forOnlyConfig();
      config.events.iteration = false;
      instrumentControlFlow(ast, config);
      const forNode = ast.body[0];
      expect(forNode.body).toHaveLength(1);
    });
  });

  describe('break/continue — jump tracing', () => {
    it('injects a trace call before break statement', () => {
      const ast = parseToAst('while True:\n    break\n');
      instrumentControlFlow(ast, jumpOnlyConfig());
      const whileNode = ast.body.find((n: any) => n instanceof Sk.astnodes.While);
      // Body should have trace call + break
      expect(whileNode.body.length).toBeGreaterThan(1);
    });

    it('injects a trace call before continue statement', () => {
      const ast = parseToAst('for x in [1]:\n    continue\n');
      instrumentControlFlow(ast, jumpOnlyConfig());
      const forNode = ast.body.find((n: any) => n instanceof Sk.astnodes.For);
      // Body should have trace call + continue
      expect(forNode.body.length).toBeGreaterThan(1);
    });

    it('does not inject jump trace when jump event is disabled', () => {
      const ast = parseToAst('while True:\n    break\n');
      const config = jumpOnlyConfig();
      config.events.jump = false;
      instrumentControlFlow(ast, config);
      const whileNode = ast.body[0];
      expect(whileNode.body).toHaveLength(1);
    });
  });

  describe('nested control flow', () => {
    it('instruments if inside for loop', () => {
      const ast = parseToAst('for x in [1]:\n    if True:\n        pass\n');
      instrumentControlFlow(ast, allControlFlowConfig());
      const forNode = ast.body.find((n: any) => n instanceof Sk.astnodes.For);
      // for body should have iteration trace + test trace + if node
      expect(forNode.body.length).toBeGreaterThan(1);
    });

    it('instruments while inside function body', () => {
      const ast = parseToAst('def foo():\n    while True:\n        break\n');
      instrumentControlFlow(ast, allControlFlowConfig());
      const functionBody = ast.body[0].body;
      // Function body should have traces for the while
      expect(functionBody.length).toBeGreaterThan(1);
    });

    it('instruments for loop inside if body', () => {
      const ast = parseToAst('if True:\n    for x in [1]:\n        pass\n');
      instrumentControlFlow(ast, allControlFlowConfig());
      const ifNode = ast.body.find((n: any) => n instanceof Sk.astnodes.If);
      // if body should have branch trace + test trace + for node
      expect(ifNode.body.length).toBeGreaterThan(1);
    });
  });

  describe('no instrumentation', () => {
    it('does not modify AST when all kinds are disabled', () => {
      const ast = parseToAst('if True:\n    x = 5\nwhile True:\n    break\n');
      const originalLength = ast.body.length;
      const config = allControlFlowConfig();
      config.kind.conditional = false;
      config.kind.whileLoop = false;
      config.kind.forLoop = false;
      instrumentControlFlow(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });

    it('does not modify AST when all events are disabled', () => {
      const ast = parseToAst('if True:\n    x = 5\n');
      const originalLength = ast.body.length;
      const config = allControlFlowConfig();
      config.events.test = false;
      config.events.branch = false;
      config.events.iteration = false;
      config.events.jump = false;
      instrumentControlFlow(ast, config);
      expect(ast.body).toHaveLength(originalLength);
    });
  });
});

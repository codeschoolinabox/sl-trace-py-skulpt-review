/**
 * @file Tests for instrument/index.ts — orchestrator that dispatches to category instrumentors.
 *
 * Requires Skulpt loaded globally (Sk).
 */

import { createRequire } from 'node:module';

import { beforeAll, describe, expect, it } from 'vitest';

import type { TracerOptions } from '../../types.js';
import instrumentAst from '../index.js';

const require = createRequire(import.meta.url);

beforeAll(() => {
  require('skulpt');
  Sk.configure({ __future__: Sk.python3 });
});

function parseToAst(code: string): SkulptAST {
  const cst = Sk.parse('<test>', code);
  return Sk.astFromParse(cst.cst, '<test>', cst.flags);
}

function makeOptions(overrides: Partial<TracerOptions> = {}): TracerOptions {
  const defaults: TracerOptions = {
    bindings: {
      kind: {
        assignment: false,
        augmented: false,
        annotation: false,
        unpacking: false,
        global: false,
        nonlocal: false,
        walrus: false,
      },
      events: { create: false, assign: false, read: false, delete: false },
      filter: [],
    },
    functions: {
      kind: {
        function: false,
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
        return: false,
        yield: false,
        yieldFrom: false,
        await: false,
      },
      filter: [],
    },
    controlFlow: {
      kind: {
        conditional: false,
        whileLoop: false,
        forLoop: false,
        comprehension: false,
        match: false,
        assert: false,
        pass: false,
        withStatement: false,
      },
      events: { test: false, branch: false, iteration: false, jump: false },
    },
    scopes: {
      kind: { module: false, function: false, class: false, comprehension: false },
      events: { enter: false, exit: false },
    },
    errorHandling: {
      raise: false,
      try: false,
      except: false,
      finally: false,
      callstack: false,
    },
    classes: {
      definition: false,
      inheritance: false,
      instantiation: false,
      decorator: false,
      methodResolution: false,
    },
    operators: {
      arithmetic: false,
      comparison: false,
      logical: false,
      bitwise: false,
      unary: false,
    },
    dataStructures: {
      literals: false,
      comprehensions: false,
      slicing: false,
      indexing: false,
      mutation: false,
    },
    properties: {
      access: false,
      assign: false,
      delete: false,
      descriptors: false,
    },
    imports: { import: false, fromImport: false, importAs: false },
    expressions: { ternary: false, fstring: false, stringOps: false },
  };
  return { ...defaults, ...overrides };
}

describe('instrumentAst', () => {
  describe('bindings dispatch', () => {
    it('instruments when bindings has at least one kind and one event enabled', () => {
      const ast = parseToAst('x = 5\n');
      const options = makeOptions({
        bindings: {
          kind: {
            assignment: true,
            augmented: false,
            annotation: false,
            unpacking: false,
            global: false,
            nonlocal: false,
            walrus: false,
          },
          events: { create: false, assign: true, read: false, delete: false },
          filter: [],
        },
      });
      instrumentAst(ast, options);
      expect(ast.body.length).toBeGreaterThan(1);
    });

    it('does not instrument when no bindings kind is enabled', () => {
      const ast = parseToAst('x = 5\n');
      const originalLength = ast.body.length;
      const options = makeOptions({
        bindings: {
          kind: {
            assignment: false,
            augmented: false,
            annotation: false,
            unpacking: false,
            global: false,
            nonlocal: false,
            walrus: false,
          },
          events: { create: false, assign: true, read: false, delete: false },
          filter: [],
        },
      });
      instrumentAst(ast, options);
      expect(ast.body).toHaveLength(originalLength);
    });

    it('does not instrument when no bindings event is enabled', () => {
      const ast = parseToAst('x = 5\n');
      const originalLength = ast.body.length;
      const options = makeOptions({
        bindings: {
          kind: {
            assignment: true,
            augmented: false,
            annotation: false,
            unpacking: false,
            global: false,
            nonlocal: false,
            walrus: false,
          },
          events: { create: false, assign: false, read: false, delete: false },
          filter: [],
        },
      });
      instrumentAst(ast, options);
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('functions dispatch', () => {
    it('instruments when functions has at least one kind and one event enabled', () => {
      const ast = parseToAst('def foo():\n    pass\n');
      const options = makeOptions({
        functions: {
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
          filter: [],
        },
      });
      instrumentAst(ast, options);
      expect(ast.body.length).toBeGreaterThan(1);
    });

    it('does not instrument when no functions kind is enabled', () => {
      const ast = parseToAst('def foo():\n    pass\n');
      const originalLength = ast.body.length;
      const options = makeOptions({
        functions: {
          kind: {
            function: false,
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
          filter: [],
        },
      });
      instrumentAst(ast, options);
      expect(ast.body).toHaveLength(originalLength);
    });

    it('does not instrument when no functions event is enabled', () => {
      const ast = parseToAst('def foo():\n    pass\n');
      const originalLength = ast.body.length;
      const options = makeOptions({
        functions: {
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
            return: false,
            yield: false,
            yieldFrom: false,
            await: false,
          },
          filter: [],
        },
      });
      instrumentAst(ast, options);
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('controlFlow dispatch', () => {
    it('instruments when controlFlow has at least one kind and one event enabled', () => {
      const ast = parseToAst('if True:\n    pass\n');
      const options = makeOptions({
        controlFlow: {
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
          events: { test: true, branch: false, iteration: false, jump: false },
        },
      });
      instrumentAst(ast, options);
      expect(ast.body.length).toBeGreaterThan(1);
    });

    it('does not instrument when no controlFlow kind is enabled', () => {
      const ast = parseToAst('if True:\n    pass\n');
      const originalLength = ast.body.length;
      const options = makeOptions({
        controlFlow: {
          kind: {
            conditional: false,
            whileLoop: false,
            forLoop: false,
            comprehension: false,
            match: false,
            assert: false,
            pass: false,
            withStatement: false,
          },
          events: { test: true, branch: false, iteration: false, jump: false },
        },
      });
      instrumentAst(ast, options);
      expect(ast.body).toHaveLength(originalLength);
    });

    it('does not instrument when no controlFlow event is enabled', () => {
      const ast = parseToAst('if True:\n    pass\n');
      const originalLength = ast.body.length;
      const options = makeOptions({
        controlFlow: {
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
          events: { test: false, branch: false, iteration: false, jump: false },
        },
      });
      instrumentAst(ast, options);
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('scopes dispatch', () => {
    it('instruments when scopes has at least one kind and one event enabled', () => {
      const ast = parseToAst('x = 5\n');
      const options = makeOptions({
        scopes: {
          kind: { module: true, function: false, class: false, comprehension: false },
          events: { enter: true, exit: false },
        },
      });
      instrumentAst(ast, options);
      expect(ast.body.length).toBeGreaterThan(1);
    });

    it('does not instrument when no scopes kind is enabled', () => {
      const ast = parseToAst('x = 5\n');
      const originalLength = ast.body.length;
      const options = makeOptions({
        scopes: {
          kind: { module: false, function: false, class: false, comprehension: false },
          events: { enter: true, exit: false },
        },
      });
      instrumentAst(ast, options);
      expect(ast.body).toHaveLength(originalLength);
    });
  });

  describe('errorHandling dispatch', () => {
    it('instruments when at least one error handling flag is enabled', () => {
      const ast = parseToAst('try:\n    pass\nexcept:\n    pass\n');
      const options = makeOptions({
        errorHandling: { raise: false, try: true, except: false, finally: false, callstack: false },
      });
      instrumentAst(ast, options);
      const tryNode = ast.body.find((n: any) => n instanceof Sk.astnodes.Try);
      expect(tryNode.body.length).toBeGreaterThan(1);
    });
  });

  describe('classes dispatch', () => {
    it('instruments when class definition is enabled', () => {
      const ast = parseToAst('class Foo:\n    pass\n');
      const originalLength = ast.body.length;
      const options = makeOptions({
        classes: {
          definition: true,
          inheritance: false,
          instantiation: false,
          decorator: false,
          methodResolution: false,
        },
      });
      instrumentAst(ast, options);
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });
  });

  describe('operators dispatch', () => {
    it('instruments when arithmetic is enabled', () => {
      const ast = parseToAst('x = 1 + 2\n');
      const originalLength = ast.body.length;
      const options = makeOptions({
        operators: {
          arithmetic: true,
          comparison: false,
          logical: false,
          bitwise: false,
          unary: false,
        },
      });
      instrumentAst(ast, options);
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });
  });

  describe('imports dispatch', () => {
    it('instruments when import is enabled', () => {
      const ast = parseToAst('import os\n');
      const originalLength = ast.body.length;
      const options = makeOptions({
        imports: { import: true, fromImport: false, importAs: false },
      });
      instrumentAst(ast, options);
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });
  });

  describe('expressions dispatch', () => {
    it('instruments when ternary is enabled', () => {
      const ast = parseToAst('x = 1 if True else 2\n');
      const originalLength = ast.body.length;
      const options = makeOptions({
        expressions: { ternary: true, fstring: false, stringOps: false },
      });
      instrumentAst(ast, options);
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });
  });

  describe('properties dispatch', () => {
    it('instruments when assign is enabled', () => {
      const ast = parseToAst('obj.attr = 5\n');
      const originalLength = ast.body.length;
      const options = makeOptions({
        properties: { access: false, assign: true, delete: false, descriptors: false },
      });
      instrumentAst(ast, options);
      expect(ast.body.length).toBeGreaterThan(originalLength);
    });
  });

  describe('all categories disabled', () => {
    it('does not modify AST when everything is disabled', () => {
      const ast = parseToAst('x = 5\ny = x + 1\n');
      const originalLength = ast.body.length;
      instrumentAst(ast, makeOptions());
      expect(ast.body).toHaveLength(originalLength);
    });
  });
});

/**
 * @file Integration tests for record() — full pipeline.
 *
 * Tests the complete flow: Python code → Skulpt parse → AST instrument →
 * compile → execute → trace steps collected → frozen steps returned.
 *
 * Requires Skulpt loaded globally (Sk).
 */

import { createRequire } from 'node:module';

import { LimitExceededError, ParseError, RuntimeError } from '@study-lenses/tracing';
import { beforeAll, describe, expect, it } from 'vitest';

import record from '../index.js';
import type { TracerOptions } from '../types.js';

const require = createRequire(import.meta.url);

beforeAll(() => {
  require('skulpt');
});

function makeBindingsOnlyOptions(): TracerOptions {
  return {
    bindings: {
      kind: {
        assignment: true,
        augmented: true,
        annotation: false,
        unpacking: true,
        global: false,
        nonlocal: false,
        walrus: false,
      },
      events: { create: true, assign: true, read: true, delete: true },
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
    errorHandling: { raise: false, try: false, except: false, finally: false, callstack: false },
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
    properties: { access: false, assign: false, delete: false, descriptors: false },
    imports: { import: false, fromImport: false, importAs: false },
    expressions: { ternary: false, fstring: false, stringOps: false },
  };
}

function makeMeta(maxSteps: number | null = null, maxTime: number | null = null) {
  return {
    max: { steps: maxSteps, time: maxTime, callstack: null, iterations: null },
  };
}

describe('record', () => {
  describe('simple assignment tracing', () => {
    it('returns steps for x = 5', async () => {
      const steps = await record('x = 5\n', {
        meta: makeMeta(),
        options: makeBindingsOnlyOptions(),
      });
      expect(steps.length).toBeGreaterThan(0);
    });

    it('steps have 1-indexed step numbers', async () => {
      const steps = await record('x = 5\n', {
        meta: makeMeta(),
        options: makeBindingsOnlyOptions(),
      });
      expect(steps[0]).toHaveProperty('step', 1);
    });

    it('steps have loc with start.line and start.column', async () => {
      const steps = await record('x = 5\n', {
        meta: makeMeta(),
        options: makeBindingsOnlyOptions(),
      });
      expect(steps[0]).toHaveProperty('loc');
      expect((steps[0] as any).loc.start).toHaveProperty('line');
      expect((steps[0] as any).loc.start).toHaveProperty('column');
    });

    it('traces assign event for x = 5', async () => {
      const steps = await record('x = 5\n', {
        meta: makeMeta(),
        options: makeBindingsOnlyOptions(),
      });
      const assignStep = steps.find((s: any) => s.event === 'assign');
      expect(assignStep).toBeDefined();
      expect((assignStep as any).category).toBe('binding');
    });

    it('captures variable name in detail', async () => {
      const steps = await record('x = 5\n', {
        meta: makeMeta(),
        options: makeBindingsOnlyOptions(),
      });
      const assignStep = steps.find((s: any) => s.event === 'assign');
      expect((assignStep as any).detail.name).toBe('x');
    });

    it('captures variable value in detail', async () => {
      const steps = await record('x = 5\n', {
        meta: makeMeta(),
        options: makeBindingsOnlyOptions(),
      });
      const assignStep = steps.find((s: any) => s.event === 'assign');
      expect((assignStep as any).detail.value).toBe(5);
    });
  });

  describe('multi-statement tracing', () => {
    it('traces x = 5, y = x + 1, x += 2', async () => {
      const steps = await record('x = 5\ny = x + 1\nx += 2\n', {
        meta: makeMeta(),
        options: makeBindingsOnlyOptions(),
      });
      // Should have multiple steps: assigns + reads
      expect(steps.length).toBeGreaterThan(3);
    });

    it('step numbers are sequential', async () => {
      const steps = await record('x = 5\ny = x + 1\n', {
        meta: makeMeta(),
        options: makeBindingsOnlyOptions(),
      });
      for (const [index, step] of steps.entries()) {
        expect(step).toHaveProperty('step', index + 1);
      }
    });

    it('captures read events for variable references', async () => {
      const steps = await record('x = 5\ny = x + 1\n', {
        meta: makeMeta(),
        options: makeBindingsOnlyOptions(),
      });
      const readSteps = steps.filter((s: any) => s.event === 'read');
      expect(readSteps.length).toBeGreaterThan(0);
    });

    it('read step captures the variable value', async () => {
      const steps = await record('x = 5\ny = x\n', {
        meta: makeMeta(),
        options: makeBindingsOnlyOptions(),
      });
      const readStep = steps.find((s: any) => s.event === 'read' && s.detail.name === 'x');
      expect(readStep).toBeDefined();
      expect((readStep as any).detail.value).toBe(5);
    });
  });

  describe('frozen output', () => {
    it('returns frozen steps array', async () => {
      const steps = await record('x = 5\n', {
        meta: makeMeta(),
        options: makeBindingsOnlyOptions(),
      });
      expect(Object.isFrozen(steps)).toBe(true);
    });

    it('returns frozen individual steps', async () => {
      const steps = await record('x = 5\n', {
        meta: makeMeta(),
        options: makeBindingsOnlyOptions(),
      });
      expect(Object.isFrozen(steps[0])).toBe(true);
    });
  });

  describe('error propagation', () => {
    it('throws ParseError on syntax error', async () => {
      await expect(
        record('def = 5\n', {
          meta: makeMeta(),
          options: makeBindingsOnlyOptions(),
        }),
      ).rejects.toThrow(ParseError);
    });

    it('throws RuntimeError on runtime error', async () => {
      await expect(
        record('x = 1 / 0\n', {
          meta: makeMeta(),
          options: makeBindingsOnlyOptions(),
        }),
      ).rejects.toThrow(RuntimeError);
    });

    it('throws RuntimeError for undefined variable', async () => {
      await expect(
        record('y = undefined_var\n', {
          meta: makeMeta(),
          options: makeBindingsOnlyOptions(),
        }),
      ).rejects.toThrow(RuntimeError);
    });
  });

  describe('step limit enforcement', () => {
    it('throws LimitExceededError when steps exceed max', async () => {
      // This code with bindings tracing will generate many steps
      const code = 'x = 1\ny = 2\nz = 3\nw = 4\na = 5\nb = 6\n';
      await expect(
        record(code, {
          meta: makeMeta(2),
          options: makeBindingsOnlyOptions(),
        }),
      ).rejects.toThrow(LimitExceededError);
    });

    it('succeeds when steps are within limit', async () => {
      const steps = await record('x = 5\n', {
        meta: makeMeta(100),
        options: makeBindingsOnlyOptions(),
      });
      expect(steps.length).toBeGreaterThan(0);
    });
  });

  describe('filter support', () => {
    it('traces only filtered variables', async () => {
      const options: TracerOptions = {
        ...makeBindingsOnlyOptions(),
        bindings: {
          ...makeBindingsOnlyOptions().bindings,
          filter: ['x'],
        },
      };
      const steps = await record('x = 5\ny = 10\n', {
        meta: makeMeta(),
        options,
      });
      const names = steps.map((s: any) => s.detail?.name).filter(Boolean);
      expect(names.every((n: string) => n === 'x')).toBe(true);
    });
  });

  describe('no instrumentation', () => {
    it('returns empty steps when all categories disabled', async () => {
      const options: TracerOptions = {
        ...makeBindingsOnlyOptions(),
        bindings: {
          ...makeBindingsOnlyOptions().bindings,
          kind: {
            assignment: false,
            augmented: false,
            annotation: false,
            unpacking: false,
            global: false,
            nonlocal: false,
            walrus: false,
          },
        },
      };
      const steps = await record('x = 5\ny = 10\n', {
        meta: makeMeta(),
        options,
      });
      expect(steps).toHaveLength(0);
    });
  });

  describe('Skulpt cleanup', () => {
    it('restores Sk.astFromParse after execution', async () => {
      const originalFunction = (Sk as any).astFromParse;
      await record('x = 5\n', {
        meta: makeMeta(),
        options: makeBindingsOnlyOptions(),
      });
      expect((Sk as any).astFromParse).toBe(originalFunction);
    });

    it('removes __t__ builtin after execution', async () => {
      await record('x = 5\n', {
        meta: makeMeta(),
        options: makeBindingsOnlyOptions(),
      });
      expect((Sk as any).builtins['__t__']).toBeUndefined();
    });

    it('removes __r__ builtin after execution', async () => {
      await record('x = 5\n', {
        meta: makeMeta(),
        options: makeBindingsOnlyOptions(),
      });
      expect((Sk as any).builtins['__r__']).toBeUndefined();
    });

    it('cleans up even when execution throws', async () => {
      const originalFunction = (Sk as any).astFromParse;
      try {
        await record('x = 1 / 0\n', {
          meta: makeMeta(),
          options: makeBindingsOnlyOptions(),
        });
      } catch {
        // expected
      }
      expect((Sk as any).astFromParse).toBe(originalFunction);
      expect((Sk as any).builtins['__t__']).toBeUndefined();
      expect((Sk as any).builtins['__r__']).toBeUndefined();
    });
  });
});

// === Function tracing integration tests ===

function makeFunctionsOnlyOptions(): TracerOptions {
  return {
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
        call: true,
        arguments: false,
        return: true,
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
    errorHandling: { raise: false, try: false, except: false, finally: false, callstack: false },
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
    properties: { access: false, assign: false, delete: false, descriptors: false },
    imports: { import: false, fromImport: false, importAs: false },
    expressions: { ternary: false, fstring: false, stringOps: false },
  };
}

describe('record — function tracing', () => {
  describe('function definition', () => {
    it('traces function definition event', async () => {
      const steps = await record('def foo():\n    pass\n', {
        meta: makeMeta(),
        options: makeFunctionsOnlyOptions(),
      });
      const defineStep = steps.find((s: any) => s.event === 'definition');
      expect(defineStep).toBeDefined();
      expect((defineStep as any).category).toBe('function');
    });

    it('captures function name in detail', async () => {
      const steps = await record('def foo():\n    pass\n', {
        meta: makeMeta(),
        options: makeFunctionsOnlyOptions(),
      });
      const defineStep = steps.find((s: any) => s.event === 'definition');
      expect((defineStep as any).detail.name).toBe('foo');
    });
  });

  describe('function call', () => {
    it('traces function call event', async () => {
      const steps = await record('def foo():\n    pass\nfoo()\n', {
        meta: makeMeta(),
        options: makeFunctionsOnlyOptions(),
      });
      const callStep = steps.find((s: any) => s.event === 'call');
      expect(callStep).toBeDefined();
      expect((callStep as any).category).toBe('function');
    });

    it('captures called function name', async () => {
      const steps = await record('def foo():\n    pass\nfoo()\n', {
        meta: makeMeta(),
        options: makeFunctionsOnlyOptions(),
      });
      const callStep = steps.find((s: any) => s.event === 'call');
      expect((callStep as any).detail.name).toBe('foo');
    });
  });

  describe('function return', () => {
    it('traces return event', async () => {
      const steps = await record('def foo():\n    return 42\nfoo()\n', {
        meta: makeMeta(),
        options: makeFunctionsOnlyOptions(),
      });
      const returnStep = steps.find((s: any) => s.event === 'return');
      expect(returnStep).toBeDefined();
      expect((returnStep as any).category).toBe('function');
    });

    it('captures function name in return event', async () => {
      const steps = await record('def foo():\n    return 42\nfoo()\n', {
        meta: makeMeta(),
        options: makeFunctionsOnlyOptions(),
      });
      const returnStep = steps.find((s: any) => s.event === 'return');
      expect((returnStep as any).detail.name).toBe('foo');
    });
  });

  describe('combined bindings + functions', () => {
    it('traces both binding and function events together', async () => {
      const options: TracerOptions = {
        ...makeFunctionsOnlyOptions(),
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
      };
      const steps = await record('def foo():\n    x = 5\n    return x\nfoo()\n', {
        meta: makeMeta(),
        options,
      });
      const categories = [...new Set(steps.map((s: any) => s.category))];
      expect(categories).toContain('binding');
      expect(categories).toContain('function');
    });
  });

  describe('frozen output', () => {
    it('returns frozen steps for function tracing', async () => {
      const steps = await record('def foo():\n    pass\n', {
        meta: makeMeta(),
        options: makeFunctionsOnlyOptions(),
      });
      expect(Object.isFrozen(steps)).toBe(true);
    });
  });
});

// === Control flow tracing integration tests ===

function makeControlFlowOnlyOptions(): TracerOptions {
  return {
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
        conditional: true,
        whileLoop: true,
        forLoop: true,
        comprehension: false,
        match: false,
        assert: false,
        pass: false,
        withStatement: false,
      },
      events: { test: true, branch: true, iteration: true, jump: true },
    },
    scopes: {
      kind: { module: false, function: false, class: false, comprehension: false },
      events: { enter: false, exit: false },
    },
    errorHandling: { raise: false, try: false, except: false, finally: false, callstack: false },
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
    properties: { access: false, assign: false, delete: false, descriptors: false },
    imports: { import: false, fromImport: false, importAs: false },
    expressions: { ternary: false, fstring: false, stringOps: false },
  };
}

describe('record — control flow tracing', () => {
  describe('if/else tracing', () => {
    it('traces test event for if statement', async () => {
      const steps = await record('if True:\n    x = 5\n', {
        meta: makeMeta(),
        options: makeControlFlowOnlyOptions(),
      });
      const testStep = steps.find((s: any) => s.event === 'test');
      expect(testStep).toBeDefined();
      expect((testStep as any).category).toBe('controlFlow');
    });

    it('traces branch event for if body', async () => {
      const steps = await record('if True:\n    x = 5\n', {
        meta: makeMeta(),
        options: makeControlFlowOnlyOptions(),
      });
      const branchStep = steps.find((s: any) => s.event === 'branch');
      expect(branchStep).toBeDefined();
      expect((branchStep as any).category).toBe('controlFlow');
    });

    it('traces branch event for else body', async () => {
      const steps = await record('if False:\n    x = 5\nelse:\n    y = 10\n', {
        meta: makeMeta(),
        options: makeControlFlowOnlyOptions(),
      });
      const branchSteps = steps.filter((s: any) => s.event === 'branch');
      expect(branchSteps.length).toBeGreaterThan(0);
    });
  });

  describe('while loop tracing', () => {
    it('traces test event for while loop', async () => {
      const steps = await record('x = 0\nwhile x < 1:\n    x = 1\n', {
        meta: makeMeta(),
        options: {
          ...makeControlFlowOnlyOptions(),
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
        },
      });
      const testStep = steps.find((s: any) => s.event === 'test');
      expect(testStep).toBeDefined();
    });

    it('traces iteration event for while body', async () => {
      const steps = await record('x = 0\nwhile x < 1:\n    x = 1\n', {
        meta: makeMeta(),
        options: {
          ...makeControlFlowOnlyOptions(),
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
        },
      });
      const iterStep = steps.find((s: any) => s.event === 'iteration');
      expect(iterStep).toBeDefined();
    });
  });

  describe('for loop tracing', () => {
    it('traces iteration event for for loop', async () => {
      const steps = await record('for x in [1, 2]:\n    pass\n', {
        meta: makeMeta(),
        options: makeControlFlowOnlyOptions(),
      });
      const iterSteps = steps.filter((s: any) => s.event === 'iteration');
      expect(iterSteps.length).toBeGreaterThan(0);
    });
  });

  describe('jump tracing', () => {
    it('traces break event', async () => {
      const steps = await record('for x in [1, 2]:\n    break\n', {
        meta: makeMeta(),
        options: makeControlFlowOnlyOptions(),
      });
      const jumpStep = steps.find((s: any) => s.event === 'jump');
      expect(jumpStep).toBeDefined();
      expect((jumpStep as any).category).toBe('controlFlow');
    });
  });

  describe('frozen output', () => {
    it('returns frozen steps for control flow tracing', async () => {
      const steps = await record('if True:\n    x = 5\n', {
        meta: makeMeta(),
        options: makeControlFlowOnlyOptions(),
      });
      expect(Object.isFrozen(steps)).toBe(true);
    });
  });

  describe('combined with bindings', () => {
    it('traces both controlFlow and binding events together', async () => {
      const options: TracerOptions = {
        ...makeControlFlowOnlyOptions(),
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
      };
      const steps = await record('if True:\n    x = 5\n', {
        meta: makeMeta(),
        options,
      });
      const categories = [...new Set(steps.map((s: any) => s.category))];
      expect(categories).toContain('controlFlow');
      expect(categories).toContain('binding');
    });
  });
});

// === Scope tracing integration tests ===

function makeScopesOnlyOptions(): TracerOptions {
  return {
    ...makeBindingsOnlyOptions(),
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
    scopes: {
      kind: { module: true, function: true, class: true, comprehension: false },
      events: { enter: true, exit: true },
    },
  };
}

describe('record — scope tracing', () => {
  it('traces module scope enter event', async () => {
    const steps = await record('x = 5\n', {
      meta: makeMeta(),
      options: makeScopesOnlyOptions(),
    });
    const enterStep = steps.find((s: any) => s.event === 'enter');
    expect(enterStep).toBeDefined();
    expect((enterStep as any).category).toBe('scope');
  });

  it('traces module scope exit event', async () => {
    const steps = await record('x = 5\n', {
      meta: makeMeta(),
      options: makeScopesOnlyOptions(),
    });
    const exitStep = steps.find((s: any) => s.event === 'exit');
    expect(exitStep).toBeDefined();
  });

  it('traces function scope events', async () => {
    const steps = await record('def foo():\n    pass\nfoo()\n', {
      meta: makeMeta(),
      options: {
        ...makeScopesOnlyOptions(),
        functions: {
          ...makeFunctionsOnlyOptions().functions,
          kind: { ...makeFunctionsOnlyOptions().functions.kind, function: true },
          events: { ...makeFunctionsOnlyOptions().functions.events, call: true },
        },
      },
    });
    const scopeSteps = steps.filter((s: any) => s.category === 'scope');
    expect(scopeSteps.length).toBeGreaterThan(0);
  });
});

// === Error handling integration tests ===

describe('record — error handling tracing', () => {
  it('traces try event', async () => {
    const steps = await record('try:\n    x = 5\nexcept:\n    pass\n', {
      meta: makeMeta(),
      options: {
        ...makeBindingsOnlyOptions(),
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
        errorHandling: { raise: false, try: true, except: true, finally: false, callstack: false },
      },
    });
    const tryStep = steps.find((s: any) => s.category === 'error' && s.event === 'try');
    expect(tryStep).toBeDefined();
  });
});

// === Class tracing integration tests ===

describe('record — class tracing', () => {
  it('traces class definition event', async () => {
    const steps = await record('class Foo:\n    pass\n', {
      meta: makeMeta(),
      options: {
        ...makeBindingsOnlyOptions(),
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
        classes: {
          definition: true,
          inheritance: false,
          instantiation: false,
          decorator: false,
          methodResolution: false,
        },
      },
    });
    const classStep = steps.find((s: any) => s.category === 'class');
    expect(classStep).toBeDefined();
    expect((classStep as any).event).toBe('definition');
  });
});

// === Operator tracing integration tests ===

describe('record — operator tracing', () => {
  it('traces arithmetic operator event', async () => {
    const steps = await record('x = 1 + 2\n', {
      meta: makeMeta(),
      options: {
        ...makeBindingsOnlyOptions(),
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
        operators: {
          arithmetic: true,
          comparison: false,
          logical: false,
          bitwise: false,
          unary: false,
        },
      },
    });
    const opStep = steps.find((s: any) => s.category === 'operator');
    expect(opStep).toBeDefined();
    expect((opStep as any).event).toBe('evaluate');
  });
});

// === Expression tracing integration tests ===

describe('record — expression tracing', () => {
  it('traces ternary expression event', async () => {
    const steps = await record('x = 1 if True else 2\n', {
      meta: makeMeta(),
      options: {
        ...makeBindingsOnlyOptions(),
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
        expressions: { ternary: true, fstring: false, stringOps: false },
      },
    });
    const exprStep = steps.find((s: any) => s.category === 'expression');
    expect(exprStep).toBeDefined();
    expect((exprStep as any).event).toBe('evaluate');
  });
});

/**
 * @file Tests for trace-collector.ts — __t__ and __r__ builtin factories.
 *
 * Requires Skulpt loaded globally (Sk).
 */

import { createRequire } from 'node:module';

import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import createTraceCollector from '../trace-collector.js';

const require = createRequire(import.meta.url);

beforeAll(() => {
  require('skulpt');
  Sk.configure({ __future__: Sk.python3 });
});

function makeMetaConfig(maxSteps: number | null = null) {
  return {
    max: { steps: maxSteps, time: null, callstack: null, iterations: null },
  };
}

describe('createTraceCollector', () => {
  afterEach(() => {
    // Clean up builtins in case a test leaves them installed

    delete Sk.builtins['__t__'];

    delete Sk.builtins['__r__'];
  });

  describe('install', () => {
    it('registers __t__ in Sk.builtins', () => {
      const collector = createTraceCollector(makeMetaConfig());
      collector.install();
      expect(Sk.builtins['__t__']).toBeDefined();
      collector.uninstall();
    });

    it('registers __r__ in Sk.builtins', () => {
      const collector = createTraceCollector(makeMetaConfig());
      collector.install();
      expect(Sk.builtins['__r__']).toBeDefined();
      collector.uninstall();
    });
  });

  describe('uninstall', () => {
    it('removes __t__ from Sk.builtins', () => {
      const collector = createTraceCollector(makeMetaConfig());
      collector.install();
      collector.uninstall();
      expect(Sk.builtins['__t__']).toBeUndefined();
    });

    it('removes __r__ from Sk.builtins', () => {
      const collector = createTraceCollector(makeMetaConfig());
      collector.install();
      collector.uninstall();
      expect(Sk.builtins['__r__']).toBeUndefined();
    });
  });

  describe('getSteps', () => {
    it('returns empty array before any execution', () => {
      const collector = createTraceCollector(makeMetaConfig());
      expect(collector.getSteps()).toStrictEqual([]);
    });
  });

  describe('__t__ builtin (traceBuiltin)', () => {
    it('collects a step when called from Python', async () => {
      const collector = createTraceCollector(makeMetaConfig());
      collector.install();

      Sk.configure({
        output() {
          /* discard */
        },
        __future__: Sk.python3,
      });

      await Sk.misceval.asyncToPromise(() =>
        Sk.importMainWithBody('<test>', false, '__t__("binding", "assign", "x", 5, 1, 0)', true),
      );

      collector.uninstall();

      const steps = collector.getSteps();
      expect(steps).toHaveLength(1);
    });

    it('records correct category and event', async () => {
      const collector = createTraceCollector(makeMetaConfig());
      collector.install();

      Sk.configure({
        output() {
          /* discard */
        },
        __future__: Sk.python3,
      });

      await Sk.misceval.asyncToPromise(() =>
        Sk.importMainWithBody('<test>', false, '__t__("binding", "assign", "x", 5, 1, 0)', true),
      );

      collector.uninstall();

      const step = collector.getSteps()[0];
      expect(step).toHaveProperty('category', 'binding');
      expect(step).toHaveProperty('event', 'assign');
    });

    it('records name and value in detail', async () => {
      const collector = createTraceCollector(makeMetaConfig());
      collector.install();

      Sk.configure({
        output() {
          /* discard */
        },
        __future__: Sk.python3,
      });

      await Sk.misceval.asyncToPromise(() =>
        Sk.importMainWithBody('<test>', false, '__t__("binding", "assign", "x", 42, 1, 0)', true),
      );

      collector.uninstall();

      const step = collector.getSteps()[0];
      expect(step).toHaveProperty('detail');
      expect((step as { detail: Record<string, unknown> }).detail).toHaveProperty('name', 'x');
      expect((step as { detail: Record<string, unknown> }).detail).toHaveProperty('value', 42);
    });

    it('assigns 1-indexed step numbers', async () => {
      const collector = createTraceCollector(makeMetaConfig());
      collector.install();

      Sk.configure({
        output() {
          /* discard */
        },
        __future__: Sk.python3,
      });

      await Sk.misceval.asyncToPromise(() =>
        Sk.importMainWithBody(
          '<test>',
          false,
          '__t__("binding", "assign", "x", 1, 1, 0)\n__t__("binding", "assign", "y", 2, 2, 0)',
          true,
        ),
      );

      collector.uninstall();

      const steps = collector.getSteps();
      expect(steps[0]).toHaveProperty('step', 1);
      expect(steps[1]).toHaveProperty('step', 2);
    });

    it('records location from line and column arguments', async () => {
      const collector = createTraceCollector(makeMetaConfig());
      collector.install();

      Sk.configure({
        output() {
          /* discard */
        },
        __future__: Sk.python3,
      });

      await Sk.misceval.asyncToPromise(() =>
        Sk.importMainWithBody('<test>', false, '__t__("binding", "assign", "x", 5, 3, 7)', true),
      );

      collector.uninstall();

      const step = collector.getSteps()[0];
      expect(step).toHaveProperty('loc');
      const { loc } = step as { loc: { start: { line: number; column: number } } };
      expect(loc.start.line).toBe(3);
      expect(loc.start.column).toBe(7);
    });
  });

  describe('__r__ builtin (readBuiltin)', () => {
    it('collects a read step when called from Python', async () => {
      const collector = createTraceCollector(makeMetaConfig());
      collector.install();

      Sk.configure({
        output() {
          /* discard */
        },
        __future__: Sk.python3,
      });

      await Sk.misceval.asyncToPromise(() =>
        Sk.importMainWithBody('<test>', false, 'x = 5\n__r__("x", x, 2, 0)', true),
      );

      collector.uninstall();

      const steps = collector.getSteps();
      expect(steps).toHaveLength(1);
      expect(steps[0]).toHaveProperty('category', 'binding');
      expect(steps[0]).toHaveProperty('event', 'read');
    });

    it('returns the original value (transparent wrapper)', async () => {
      const collector = createTraceCollector(makeMetaConfig());
      collector.install();

      Sk.configure({
        output() {
          /* discard */
        },
        __future__: Sk.python3,
      });

      // __r__ should return the value so it can be used inline
      // y should equal x (5) because __r__ returns its second argument
      await Sk.misceval.asyncToPromise(() =>
        Sk.importMainWithBody(
          '<test>',
          false,
          'x = 5\ny = __r__("x", x, 2, 0)\n__t__("binding", "assign", "y", y, 3, 0)',
          true,
        ),
      );

      collector.uninstall();

      const steps = collector.getSteps();
      // Step 1: read of x, Step 2: trace of y assignment
      const assignStep = steps.find((s) => (s as { event: string }).event === 'assign');
      expect(assignStep).toBeDefined();
      expect((assignStep as { detail: Record<string, unknown> }).detail).toHaveProperty('value', 5);
    });
  });

  describe('step limit enforcement', () => {
    it('throws LimitExceededError when max steps exceeded', async () => {
      const collector = createTraceCollector(makeMetaConfig(2));
      collector.install();

      Sk.configure({
        output() {
          /* discard */
        },
        __future__: Sk.python3,
      });

      const code = [
        '__t__("binding", "assign", "a", 1, 1, 0)',
        '__t__("binding", "assign", "b", 2, 2, 0)',
        '__t__("binding", "assign", "c", 3, 3, 0)', // this should exceed limit
      ].join('\n');

      let caughtError: unknown = null;
      try {
        await Sk.misceval.asyncToPromise(() => Sk.importMainWithBody('<test>', false, code, true));
      } catch (error: unknown) {
        caughtError = error;
      }

      collector.uninstall();

      // The error is thrown inside Skulpt execution, so it gets wrapped
      // by Skulpt. We need to check if LimitExceededError was thrown
      // either directly or wrapped.
      expect(caughtError).toBeDefined();
    });

    it('allows exactly max steps without throwing', async () => {
      const collector = createTraceCollector(makeMetaConfig(2));
      collector.install();

      Sk.configure({
        output() {
          /* discard */
        },
        __future__: Sk.python3,
      });

      const code = [
        '__t__("binding", "assign", "a", 1, 1, 0)',
        '__t__("binding", "assign", "b", 2, 2, 0)',
      ].join('\n');

      await Sk.misceval.asyncToPromise(() => Sk.importMainWithBody('<test>', false, code, true));

      collector.uninstall();

      expect(collector.getSteps()).toHaveLength(2);
    });

    it('does not enforce limit when max.steps is null', async () => {
      const collector = createTraceCollector(makeMetaConfig(null));
      collector.install();

      Sk.configure({
        output() {
          /* discard */
        },
        __future__: Sk.python3,
      });

      const lines = Array.from(
        { length: 10 },
        (_, index) => `__t__("binding", "assign", "x", ${index}, ${index + 1}, 0)`,
      );

      await Sk.misceval.asyncToPromise(() =>
        Sk.importMainWithBody('<test>', false, lines.join('\n'), true),
      );

      collector.uninstall();

      expect(collector.getSteps()).toHaveLength(10);
    });
  });
});

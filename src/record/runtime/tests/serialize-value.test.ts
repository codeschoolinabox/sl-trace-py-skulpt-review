/**
 * @file Tests for serialize-value.ts — Skulpt Python value to JSONValue conversion.
 *
 * Requires Skulpt loaded globally (Sk).
 */

import { createRequire } from 'node:module';

import { beforeAll, describe, expect, it } from 'vitest';

import serializeValue from '../serialize-value.js';

const require = createRequire(import.meta.url);

beforeAll(() => {
  require('skulpt');
  Sk.configure({ __future__: Sk.python3 });
});

describe('serializeValue', () => {
  describe('integers', () => {
    it('serializes a small integer', () => {
      const pyInt = new Sk.builtin.int_(42);
      expect(serializeValue(pyInt)).toBe(42);
    });

    it('serializes zero', () => {
      const pyInt = new Sk.builtin.int_(0);
      expect(serializeValue(pyInt)).toBe(0);
    });

    it('serializes negative integer', () => {
      const pyInt = new Sk.builtin.int_(-7);
      expect(serializeValue(pyInt)).toBe(-7);
    });
  });

  describe('floats', () => {
    it('serializes a float', () => {
      const pyFloat = new Sk.builtin.float_(3.14);
      expect(serializeValue(pyFloat)).toBeCloseTo(3.14);
    });

    it('serializes Infinity as string', () => {
      const pyFloat = new Sk.builtin.float_(Infinity);
      expect(serializeValue(pyFloat)).toBe('Infinity');
    });

    it('serializes NaN as string', () => {
      const pyFloat = new Sk.builtin.float_(Number.NaN);
      expect(serializeValue(pyFloat)).toBe('NaN');
    });
  });

  describe('strings', () => {
    it('serializes a short string', () => {
      const pyString = new Sk.builtin.str('hello');
      expect(serializeValue(pyString)).toBe('hello');
    });

    it('serializes an empty string', () => {
      const pyString = new Sk.builtin.str('');
      expect(serializeValue(pyString)).toBe('');
    });

    it('truncates strings longer than 200 characters', () => {
      const longString = 'a'.repeat(250);
      const pyString = new Sk.builtin.str(longString);
      const result = serializeValue(pyString) as string;
      expect(result.length).toBe(203); // 200 chars + '...'
      expect(result.endsWith('...')).toBe(true);
    });
  });

  describe('booleans', () => {
    it('serializes True', () => {
      expect(serializeValue(Sk.builtin.bool.true$)).toBe(true);
    });

    it('serializes False', () => {
      expect(serializeValue(Sk.builtin.bool.false$)).toBe(false);
    });
  });

  describe('None', () => {
    it('serializes None as null', () => {
      expect(serializeValue(Sk.builtin.none.none$)).toBe(null);
    });
  });

  describe('lists', () => {
    it('serializes a list of integers', () => {
      const pyList = new Sk.builtin.list([
        new Sk.builtin.int_(1),
        new Sk.builtin.int_(2),
        new Sk.builtin.int_(3),
      ]);
      expect(serializeValue(pyList)).toStrictEqual([1, 2, 3]);
    });

    it('serializes an empty list', () => {
      const pyList = new Sk.builtin.list([]);
      expect(serializeValue(pyList)).toStrictEqual([]);
    });
  });

  describe('dicts', () => {
    it('serializes a simple dict', () => {
      const pyDict = new Sk.builtin.dict([new Sk.builtin.str('x'), new Sk.builtin.int_(1)]);
      expect(serializeValue(pyDict)).toStrictEqual({ x: 1 });
    });
  });

  describe('edge cases', () => {
    it('returns null for plain JS objects (remapToJs returns null)', () => {
      const plainObject = { key: 'value' };
      expect(serializeValue(plainObject)).toBe(null);
    });

    it('returns "<unserializable>" for null input (remapToJs throws)', () => {
      expect(serializeValue(null)).toBe('<unserializable>');
    });

    it('returns null for undefined input (remapToJs returns null)', () => {
      expect(serializeValue()).toBe(null);
    });
  });
});

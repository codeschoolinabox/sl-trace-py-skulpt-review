/**
 * @file Tests for ast-helpers.ts — Skulpt AST node construction helpers.
 *
 * Requires Skulpt loaded globally (Sk).
 */

import { createRequire } from 'node:module';

import { beforeAll, describe, expect, it } from 'vitest';

import astHelpers from '../ast-helpers.js';

const require = createRequire(import.meta.url);

beforeAll(() => {
  require('skulpt');
  Sk.configure({ __future__: Sk.python3 });
});

describe('astHelpers', () => {
  describe('makeString', () => {
    it('creates a Str AST node', () => {
      const node = astHelpers.makeString('hello', 1, 0);
      expect(node).toBeInstanceOf(Sk.astnodes.Str);
    });

    it('sets lineno on the node', () => {
      const node = astHelpers.makeString('hello', 5, 3);
      expect(node.lineno).toBe(5);
    });

    it('sets col_offset on the node', () => {
      const node = astHelpers.makeString('hello', 5, 3);
      expect(node.col_offset).toBe(3);
    });

    it('stores value as Sk.builtin.str', () => {
      const node = astHelpers.makeString('test', 1, 0);
      expect(node.s).toBeInstanceOf(Sk.builtin.str);
    });
  });

  describe('makeNumber', () => {
    it('creates a Num AST node', () => {
      const node = astHelpers.makeNumber(42, 1, 0);
      expect(node).toBeInstanceOf(Sk.astnodes.Num);
    });

    it('stores the numeric value', () => {
      const node = astHelpers.makeNumber(42, 1, 0);
      expect(node.n).toBe(42);
    });

    it('sets lineno on the node', () => {
      const node = astHelpers.makeNumber(7, 3, 2);
      expect(node.lineno).toBe(3);
    });
  });

  describe('makeName', () => {
    it('creates a Name AST node', () => {
      const node = astHelpers.makeName('x', Sk.astnodes.Load, 1, 0);
      expect(node).toBeInstanceOf(Sk.astnodes.Name);
    });

    it('stores id as Sk.builtin.str', () => {
      const node = astHelpers.makeName('myVar', Sk.astnodes.Load, 1, 0);
      expect(node.id).toBeInstanceOf(Sk.builtin.str);
      expect(node.id.v).toBe('myVar');
    });

    it('sets context to the provided constructor', () => {
      const node = astHelpers.makeName('x', Sk.astnodes.Load, 1, 0);
      expect(node.ctx).toBe(Sk.astnodes.Load);
    });

    it('sets lineno and col_offset', () => {
      const node = astHelpers.makeName('x', Sk.astnodes.Load, 7, 4);
      expect(node.lineno).toBe(7);
      expect(node.col_offset).toBe(4);
    });
  });

  describe('makeCall', () => {
    it('creates a Call AST node', () => {
      const node = astHelpers.makeCall('__t__', [], 1, 0);
      expect(node).toBeInstanceOf(Sk.astnodes.Call);
    });

    it('sets func to a Name node with Load context', () => {
      const node = astHelpers.makeCall('__t__', [], 1, 0);
      expect(node.func).toBeInstanceOf(Sk.astnodes.Name);
      expect(node.func.id.v).toBe('__t__');
      expect(node.func.ctx).toBe(Sk.astnodes.Load);
    });

    it('passes arguments to the Call node', () => {
      const argument1 = astHelpers.makeString('binding', 1, 0);
      const argument2 = astHelpers.makeString('assign', 1, 0);
      const node = astHelpers.makeCall('__t__', [argument1, argument2], 1, 0);
      expect(node.args).toHaveLength(2);
    });

    it('sets lineno and col_offset', () => {
      const node = astHelpers.makeCall('myFunc', [], 5, 10);
      expect(node.lineno).toBe(5);
      expect(node.col_offset).toBe(10);
    });
  });

  describe('makeExpressionStatement', () => {
    it('creates an Expr AST node', () => {
      const callNode = astHelpers.makeCall('__t__', [], 1, 0);
      const node = astHelpers.makeExpressionStatement(callNode, 1, 0);
      expect(node).toBeInstanceOf(Sk.astnodes.Expr);
    });

    it('wraps the provided value', () => {
      const callNode = astHelpers.makeCall('__t__', [], 1, 0);
      const node = astHelpers.makeExpressionStatement(callNode, 1, 0);
      expect(node.value).toBe(callNode);
    });
  });

  describe('makeTraceCall', () => {
    it('creates an Expr wrapping a Call to __t__', () => {
      const node = astHelpers.makeTraceCall('binding', 'assign', [], 1, 0);
      expect(node).toBeInstanceOf(Sk.astnodes.Expr);
      expect(node.value).toBeInstanceOf(Sk.astnodes.Call);
      expect(node.value.func.id.v).toBe('__t__');
    });

    it('passes category and event as first two string args', () => {
      const node = astHelpers.makeTraceCall('binding', 'assign', [], 1, 0);
      const callArguments = node.value.args;
      expect(callArguments[0]).toBeInstanceOf(Sk.astnodes.Str);
      expect(callArguments[1]).toBeInstanceOf(Sk.astnodes.Str);
    });

    it('appends extra arguments after category and event', () => {
      const extra = [astHelpers.makeString('x', 1, 0), astHelpers.makeNumber(5, 1, 0)];
      const node = astHelpers.makeTraceCall('binding', 'assign', extra, 1, 0);
      const callArguments = node.value.args;
      // category + event + 2 extra = 4
      expect(callArguments).toHaveLength(4);
    });
  });

  describe('makeReadWrap', () => {
    it('creates a Call to __r__', () => {
      const nameNode = astHelpers.makeName('x', Sk.astnodes.Load, 1, 0);
      const node = astHelpers.makeReadWrap('x', nameNode, 1, 0);
      expect(node).toBeInstanceOf(Sk.astnodes.Call);
      expect(node.func.id.v).toBe('__r__');
    });

    it('passes variable name as first string arg', () => {
      const nameNode = astHelpers.makeName('myVar', Sk.astnodes.Load, 2, 5);
      const node = astHelpers.makeReadWrap('myVar', nameNode, 2, 5);
      expect(node.args[0]).toBeInstanceOf(Sk.astnodes.Str);
    });

    it('passes the original Name node as second arg', () => {
      const nameNode = astHelpers.makeName('x', Sk.astnodes.Load, 1, 0);
      const node = astHelpers.makeReadWrap('x', nameNode, 1, 0);
      expect(node.args[1]).toBe(nameNode);
    });

    it('passes line and column as third and fourth Num args', () => {
      const nameNode = astHelpers.makeName('x', Sk.astnodes.Load, 3, 7);
      const node = astHelpers.makeReadWrap('x', nameNode, 3, 7);
      expect(node.args[2]).toBeInstanceOf(Sk.astnodes.Num);
      expect(node.args[2].n).toBe(3);
      expect(node.args[3]).toBeInstanceOf(Sk.astnodes.Num);
      expect(node.args[3].n).toBe(7);
    });
  });
});

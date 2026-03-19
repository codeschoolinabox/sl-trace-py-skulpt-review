import { LimitExceededError, ParseError, RuntimeError } from '@study-lenses/tracing';
import { describe, expect, it } from 'vitest';

import mapSkulptError from '../map-skulpt-error.js';

describe('mapSkulptError', () => {
  describe('Skulpt errors with traceback', () => {
    it('maps SyntaxError to ParseError', () => {
      const skulptError = {
        traceback: [{ lineno: 3, colno: 5 }],
        args: { v: ['invalid syntax'] },
        tp$name: 'SyntaxError',
      };
      const result = mapSkulptError(skulptError);
      expect(result).toBeInstanceOf(ParseError);
    });

    it('maps IndentationError to ParseError', () => {
      const skulptError = {
        traceback: [{ lineno: 2, colno: 0 }],
        args: { v: ['unexpected indent'] },
        tp$name: 'IndentationError',
      };
      const result = mapSkulptError(skulptError);
      expect(result).toBeInstanceOf(ParseError);
    });

    it('maps NameError to RuntimeError', () => {
      const skulptError = {
        traceback: [{ lineno: 1, colno: 0 }],
        args: { v: ["name 'x' is not defined"] },
        tp$name: 'NameError',
      };
      const result = mapSkulptError(skulptError);
      expect(result).toBeInstanceOf(RuntimeError);
    });

    it('maps TypeError to RuntimeError', () => {
      const skulptError = {
        traceback: [{ lineno: 5, colno: 10 }],
        args: { v: ['unsupported operand type'] },
        tp$name: 'TypeError',
      };
      const result = mapSkulptError(skulptError);
      expect(result).toBeInstanceOf(RuntimeError);
    });

    it('preserves error message from args.v[0]', () => {
      const skulptError = {
        traceback: [{ lineno: 1, colno: 0 }],
        args: { v: ['division by zero'] },
        tp$name: 'ZeroDivisionError',
      };
      const result = mapSkulptError(skulptError);
      expect(result.message).toBe('division by zero');
    });

    it('uses "Unknown error" when args.v[0] is missing', () => {
      const skulptError = {
        traceback: [{ lineno: 1, colno: 0 }],
        args: { v: [] },
        tp$name: 'RuntimeError',
      };
      const result = mapSkulptError(skulptError);
      expect(result.message).toBe('Unknown error');
    });
  });

  describe('traceback location handling', () => {
    it('defaults lineno to 1 when missing', () => {
      const skulptError = {
        traceback: [{}],
        args: { v: ['error'] },
        tp$name: 'SyntaxError',
      };
      const result = mapSkulptError(skulptError) as ParseError;
      expect(result).toBeInstanceOf(ParseError);
    });

    it('defaults colno to 0 when missing', () => {
      const skulptError = {
        traceback: [{ lineno: 5 }],
        args: { v: ['error'] },
        tp$name: 'SyntaxError',
      };
      const result = mapSkulptError(skulptError) as ParseError;
      expect(result).toBeInstanceOf(ParseError);
    });

    it('handles empty traceback array', () => {
      const skulptError = {
        traceback: [],
        args: { v: ['error'] },
        tp$name: 'SyntaxError',
      };
      const result = mapSkulptError(skulptError);
      expect(result).toBeInstanceOf(ParseError);
    });
  });

  describe('plain Error objects', () => {
    it('wraps Error in RuntimeError', () => {
      const error = new Error('something went wrong');
      const result = mapSkulptError(error);
      expect(result).toBeInstanceOf(RuntimeError);
    });

    it('preserves Error message', () => {
      const error = new Error('timeout exceeded');
      const result = mapSkulptError(error);
      expect(result.message).toBe('timeout exceeded');
    });
  });

  describe('unknown values', () => {
    it('wraps string in RuntimeError', () => {
      const result = mapSkulptError('some string error');
      expect(result).toBeInstanceOf(RuntimeError);
    });

    it('converts string to message', () => {
      const result = mapSkulptError('some string error');
      expect(result.message).toBe('some string error');
    });

    it('wraps number in RuntimeError', () => {
      const result = mapSkulptError(42);
      expect(result).toBeInstanceOf(RuntimeError);
    });

    it('wraps null in RuntimeError', () => {
      const result = mapSkulptError(null);
      expect(result).toBeInstanceOf(RuntimeError);
    });

    it('wraps undefined in RuntimeError', () => {
      const result = mapSkulptError();
      expect(result).toBeInstanceOf(RuntimeError);
    });
  });

  describe('passthrough for @study-lenses/tracing errors', () => {
    it('passes through LimitExceededError directly', () => {
      const original = new LimitExceededError('too many steps', 'steps', 100);
      const result = mapSkulptError(original);
      expect(result).toBe(original);
    });

    it('passes through ParseError directly', () => {
      const original = new ParseError('bad syntax', { line: 1, column: 0 });
      const result = mapSkulptError(original);
      expect(result).toBe(original);
    });

    it('passes through RuntimeError directly', () => {
      const original = new RuntimeError('runtime fail');
      const result = mapSkulptError(original);
      expect(result).toBe(original);
    });
  });

  describe('nativeError unwrapping', () => {
    it('unwraps LimitExceededError from Skulpt wrapper', () => {
      const native = new LimitExceededError('too many steps', 'steps', 50);
      const wrapper = { nativeError: native };
      const result = mapSkulptError(wrapper);
      expect(result).toBe(native);
    });

    it('unwraps ParseError from Skulpt wrapper', () => {
      const native = new ParseError('syntax error', { line: 1, column: 0 });
      const wrapper = { nativeError: native };
      const result = mapSkulptError(wrapper);
      expect(result).toBe(native);
    });

    it('unwraps RuntimeError from Skulpt wrapper', () => {
      const native = new RuntimeError('runtime error');
      const wrapper = { nativeError: native };
      const result = mapSkulptError(wrapper);
      expect(result).toBe(native);
    });
  });
});

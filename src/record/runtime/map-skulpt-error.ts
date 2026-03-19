/**
 * @file Map Skulpt errors to @study-lenses/tracing error types.
 */

import { LimitExceededError, ParseError, RuntimeError } from '@study-lenses/tracing';

type NativeErrorCarrier = {
  readonly nativeError?: unknown;
};

type SkulptTracebackErrorCarrier = {
  readonly args?: { readonly v?: unknown };
  readonly traceback?: unknown;
  readonly tp$name?: unknown;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

function mapKnownTracingError(error: unknown): Error | undefined {
  if (error instanceof LimitExceededError) return error;
  if (error instanceof ParseError) return error;
  if (error instanceof RuntimeError) return error;

  if (!isObject(error)) return undefined;

  const { nativeError } = error as NativeErrorCarrier;
  if (nativeError instanceof LimitExceededError) return nativeError;
  if (nativeError instanceof ParseError) return nativeError;
  if (nativeError instanceof RuntimeError) return nativeError;

  return undefined;
}

function extractMessage(argumentsV: unknown): string {
  if (!Array.isArray(argumentsV) || argumentsV.length === 0) return 'Unknown error';
  return String(argumentsV[0] ?? 'Unknown error');
}

function extractLocation(
  traceback: unknown,
): { readonly line: number; readonly column: number } | undefined {
  if (!Array.isArray(traceback) || traceback.length === 0) return undefined;
  const first = (traceback as readonly unknown[])[0];
  if (!isObject(first)) return undefined;

  const { lineno, colno } = first as { readonly lineno?: unknown; readonly colno?: unknown };

  if (typeof lineno !== 'number' && typeof colno !== 'number') return undefined;

  return {
    line: typeof lineno === 'number' ? lineno : 1,
    column: typeof colno === 'number' ? colno : 0,
  };
}

function mapSkulptTracebackError(error: unknown): Error | undefined {
  if (!isObject(error) || !('traceback' in error)) return undefined;

  const skulptError = error as SkulptTracebackErrorCarrier;
  const message = extractMessage(skulptError.args?.v);
  const location = extractLocation(skulptError.traceback);

  const typeNameValue = skulptError['tp$name'];
  const typeName = typeof typeNameValue === 'string' ? typeNameValue : '';
  if (typeName === 'SyntaxError' || typeName === 'IndentationError') {
    return new ParseError(message, location ?? { line: 1, column: 0 });
  }

  return new RuntimeError(message, location);
}

function mapSkulptError(error: unknown): Error {
  // Pass through @study-lenses/tracing errors that were thrown from builtins
  // and wrapped by Skulpt — check both the error itself and any nativeError property.
  const knownError = mapKnownTracingError(error);
  if (knownError) return knownError;

  const skulptError = mapSkulptTracebackError(error);
  if (skulptError) return skulptError;

  if (error instanceof Error) return new RuntimeError(error.message);
  return new RuntimeError(String(error));
}

export default mapSkulptError;

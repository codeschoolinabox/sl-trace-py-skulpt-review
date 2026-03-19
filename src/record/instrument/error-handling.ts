/**
 * @file Error handling instrumentation — inject trace calls for error-related events.
 *
 * Handles: raise, try, except, finally.
 * Before Raise: inserts __t__('error', 'raise', ..., line, col).
 * At Try body start: inserts __t__('error', 'try', ..., line, col).
 * At ExceptHandler body start: inserts __t__('error', 'except', errorType, line, col).
 * At Finally body start: inserts __t__('error', 'finally', ..., line, col).
 */

/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-explicit-any, functional/prefer-readonly-type, functional/immutable-data */

import type { TracerOptions } from '../types.js';

import astHelpers from './ast-helpers.js';

type ErrorHandlingConfig = TracerOptions['errorHandling'];

function instrumentErrorHandling(ast: any, config: ErrorHandlingConfig): void {
  if (!Array.isArray(ast.body)) return;
  instrumentBody(ast.body, config);
}

function instrumentBody(body: any[] | null | undefined, config: ErrorHandlingConfig): void {
  if (!body) return;
  const newBody: any[] = [];

  for (const statement of body) {
    recurseIntoBody(statement, config);

    if (statement instanceof Sk.astnodes.Try) {
      handleTry(statement, config);
    }

    if (statement instanceof Sk.astnodes.Raise && config.raise) {
      newBody.push(makeErrorTraceCall('raise', 'raise', statement));
    }

    newBody.push(statement);
  }

  replaceBodyInPlace(body, newBody);
}

function handleTry(tryNode: any, config: ErrorHandlingConfig): void {
  if (config.try) {
    const body = tryNode.body as unknown[] | null | undefined;
    if (body) {
      body.unshift(makeErrorTraceCall('try', 'try', tryNode) as unknown);
    }
  }

  if (config.except) {
    for (const handler of tryNode.handlers ?? []) {
      const errorType = extractExceptType(handler);
      const handlerBody = handler.body as unknown[] | null | undefined;
      if (handlerBody) {
        handlerBody.unshift(
          astHelpers.makeTraceCall(
            'error',
            'except',
            [
              astHelpers.makeString(errorType, handler.lineno, handler.col_offset),
              astHelpers.makeString(errorType, handler.lineno, handler.col_offset),
              astHelpers.makeNumber(handler.lineno, handler.lineno, handler.col_offset),
              astHelpers.makeNumber(handler.col_offset, handler.lineno, handler.col_offset),
            ],
            handler.lineno,
            handler.col_offset,
          ) as unknown,
        );
      }
    }
  }

  if (config.finally && tryNode.finalbody && tryNode.finalbody.length > 0) {
    const finalbody = tryNode.finalbody as unknown[];
    finalbody.unshift(makeErrorTraceCall('finally', 'finally', tryNode) as unknown);
  }
}

function makeErrorTraceCall(event: string, kind: string, node: any): any {
  return astHelpers.makeTraceCall(
    'error',
    event,
    [
      astHelpers.makeString(kind, node.lineno, node.col_offset),
      astHelpers.makeString(kind, node.lineno, node.col_offset),
      astHelpers.makeNumber(node.lineno, node.lineno, node.col_offset),
      astHelpers.makeNumber(node.col_offset, node.lineno, node.col_offset),
    ],
    node.lineno,
    node.col_offset,
  );
}

function extractExceptType(handler: any): string {
  if (handler.type && handler.type instanceof Sk.astnodes.Name) {
    return String(handler.type.id?.v ?? handler.type.id);
  }
  return 'BaseException';
}

function recurseIntoBody(node: any, config: ErrorHandlingConfig): void {
  if (node instanceof Sk.astnodes.FunctionDef || node instanceof Sk.astnodes.AsyncFunctionDef) {
    instrumentBody(node.body, config);
  }
  if (node instanceof Sk.astnodes.ClassDef) {
    instrumentBody(node.body, config);
  }
  if (node instanceof Sk.astnodes.If) {
    instrumentBody(node.body, config);
    if (node.orelse) instrumentBody(node.orelse, config);
  }
  if (node instanceof Sk.astnodes.For || node instanceof Sk.astnodes.AsyncFor) {
    instrumentBody(node.body, config);
    if (node.orelse) instrumentBody(node.orelse, config);
  }
  if (node instanceof Sk.astnodes.While) {
    instrumentBody(node.body, config);
    if (node.orelse) instrumentBody(node.orelse, config);
  }
  if (node instanceof Sk.astnodes.With) {
    instrumentBody(node.body, config);
  }
}

function replaceBodyInPlace(body: any[], newBody: any[]): void {
  body.length = 0;
  for (const statement of newBody) {
    body.push(statement);
  }
}

export default instrumentErrorHandling;

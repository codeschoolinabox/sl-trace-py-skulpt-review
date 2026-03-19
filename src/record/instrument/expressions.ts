/**
 * @file Expression instrumentation — inject trace calls for expression events.
 *
 * Handles: ternary (IfExp), f-string (JoinedStr), string operations.
 * Traces at statement level — after statements containing these expression types.
 */

/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-explicit-any, functional/prefer-readonly-type, functional/immutable-data */

import type { TracerOptions } from '../types.js';

import astHelpers from './ast-helpers.js';

type ExpressionsConfig = TracerOptions['expressions'];

function instrumentExpressions(ast: any, config: ExpressionsConfig): void {
  if (!Array.isArray(ast.body)) return;
  instrumentBody(ast.body, config);
}

function instrumentBody(body: any[] | null | undefined, config: ExpressionsConfig): void {
  if (!body) return;
  const newBody: any[] = [];

  for (const statement of body) {
    recurseIntoBody(statement, config);

    newBody.push(statement);

    const expression = extractExpression(statement);
    if (expression) {
      collectExpressionTraces(expression, config, statement.lineno, statement.col_offset, newBody);
    }
  }

  replaceBodyInPlace(body, newBody);
}

function collectExpressionTraces(
  node: any,
  config: ExpressionsConfig,
  line: number,
  column: number,
  newBody: any[],
): void {
  if (!node) return;

  // Ternary: x if cond else y
  if (node instanceof Sk.astnodes.IfExp && config.ternary) {
    newBody.push(makeExpressionTrace('ternary', line, column));
  }

  // F-string: f"hello {name}" — Skulpt represents as JoinedStr
  if (node instanceof Sk.astnodes.JoinedStr && config.fstring) {
    newBody.push(makeExpressionTrace('fstring', line, column));
  }

  // Recurse into sub-expressions
  recurseIntoExpression(node, config, line, column, newBody);
}

function recurseIntoExpression(
  node: any,
  config: ExpressionsConfig,
  line: number,
  column: number,
  newBody: any[],
): void {
  if (node instanceof Sk.astnodes.BinOp) {
    collectExpressionTraces(node.left, config, line, column, newBody);
    collectExpressionTraces(node.right, config, line, column, newBody);
  }
  if (node instanceof Sk.astnodes.Call) {
    for (const argument of node.args ?? []) {
      collectExpressionTraces(argument, config, line, column, newBody);
    }
  }
  if (node instanceof Sk.astnodes.IfExp) {
    collectExpressionTraces(node.test, config, line, column, newBody);
    collectExpressionTraces(node.body, config, line, column, newBody);
    collectExpressionTraces(node.orelse, config, line, column, newBody);
  }
}

function makeExpressionTrace(kind: string, line: number, column: number): any {
  return astHelpers.makeTraceCall(
    'expression',
    'evaluate',
    [
      astHelpers.makeString(kind, line, column),
      astHelpers.makeString(kind, line, column),
      astHelpers.makeNumber(line, line, column),
      astHelpers.makeNumber(column, line, column),
    ],
    line,
    column,
  );
}

function recurseIntoBody(node: any, config: ExpressionsConfig): void {
  instrumentFunctionAndClassBodies(node, config);
  instrumentIfBodies(node, config);
  instrumentForAndWhileBodies(node, config);
  instrumentTryBodies(node, config);
  instrumentWithBodies(node, config);
}

function extractExpression(statement: any): unknown {
  if (statement instanceof Sk.astnodes.Assign) return statement.value as unknown;
  if (statement instanceof Sk.astnodes.AugAssign) return statement.value as unknown;
  if (statement instanceof Sk.astnodes.Expr) return statement.value as unknown;
  if (statement instanceof Sk.astnodes.Return) return statement.value as unknown;
  return null;
}

function instrumentFunctionAndClassBodies(node: any, config: ExpressionsConfig): void {
  if (node instanceof Sk.astnodes.FunctionDef || node instanceof Sk.astnodes.AsyncFunctionDef) {
    instrumentBody(node.body, config);
    return;
  }

  if (node instanceof Sk.astnodes.ClassDef) {
    instrumentBody(node.body, config);
  }
}

function instrumentIfBodies(node: any, config: ExpressionsConfig): void {
  if (!(node instanceof Sk.astnodes.If)) return;
  instrumentBody(node.body, config);
  if (node.orelse) instrumentBody(node.orelse, config);
}

function instrumentForAndWhileBodies(node: any, config: ExpressionsConfig): void {
  if (node instanceof Sk.astnodes.For || node instanceof Sk.astnodes.AsyncFor) {
    instrumentBody(node.body, config);
    if (node.orelse) instrumentBody(node.orelse, config);
  }

  if (node instanceof Sk.astnodes.While) {
    instrumentBody(node.body, config);
    if (node.orelse) instrumentBody(node.orelse, config);
  }
}

function instrumentTryBodies(node: any, config: ExpressionsConfig): void {
  if (!(node instanceof Sk.astnodes.Try)) return;

  instrumentBody(node.body, config);
  for (const handler of node.handlers ?? []) {
    instrumentBody(handler.body, config);
  }
  if (node.orelse) instrumentBody(node.orelse, config);
  if (node.finalbody) instrumentBody(node.finalbody, config);
}

function instrumentWithBodies(node: any, config: ExpressionsConfig): void {
  if (!(node instanceof Sk.astnodes.With)) return;
  instrumentBody(node.body, config);
}

function replaceBodyInPlace(body: any[], newBody: any[]): void {
  body.length = 0;
  for (const statement of newBody) {
    body.push(statement);
  }
}

export default instrumentExpressions;

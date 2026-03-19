/**
 * @file Operator instrumentation — inject trace calls for operator events.
 *
 * Traces operators at the statement level. For statements containing BinOp,
 * Compare, BoolOp, or UnaryOp, injects a trace call AFTER the statement
 * that logs which operator was used.
 *
 * Note: does NOT wrap the operator expression itself (that would require
 * reimplementing Python's operator dispatch). Instead traces operator presence
 * at the statement level for educational visibility.
 */

/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-explicit-any, functional/prefer-readonly-type, functional/immutable-data */

import type { TracerOptions } from '../types.js';

import astHelpers from './ast-helpers.js';

type OperatorsConfig = TracerOptions['operators'];

function instrumentOperators(ast: any, config: OperatorsConfig): void {
  if (!Array.isArray(ast.body)) return;
  instrumentBody(ast.body, config);
}

function instrumentBody(body: any[] | null | undefined, config: OperatorsConfig): void {
  if (!body) return;
  const newBody: any[] = [];

  for (const statement of body) {
    recurseIntoBody(statement, config);

    newBody.push(statement);

    // Scan expression-containing statements for operators
    const expression = extractExpression(statement);
    if (expression) {
      collectOperatorTraces(expression, config, statement.lineno, statement.col_offset, newBody);
    }
  }

  replaceBodyInPlace(body, newBody);
}

function collectOperatorTraces(
  node: any,
  config: OperatorsConfig,
  line: number,
  column: number,
  newBody: any[],
): void {
  if (!node) return;

  if (node instanceof Sk.astnodes.BinOp && config.arithmetic) {
    const op = extractBinOp(node.op);
    newBody.push(makeOperatorTrace(op, line, column));
  }

  if (node instanceof Sk.astnodes.Compare && config.comparison) {
    for (const op of node.ops ?? []) {
      const opString = extractCmpOp(op);
      newBody.push(makeOperatorTrace(opString, line, column));
    }
  }

  if (node instanceof Sk.astnodes.BoolOp && config.logical) {
    const op = node.op === Sk.astnodes.And ? 'and' : 'or';
    newBody.push(makeOperatorTrace(op, line, column));
  }

  if (node instanceof Sk.astnodes.UnaryOp && config.unary) {
    const op = extractUnaryOp(node.op);
    newBody.push(makeOperatorTrace(op, line, column));
  }

  // Recurse into sub-expressions
  recurseIntoExpression(node, config, line, column, newBody);
}

function recurseIntoExpression(
  node: any,
  config: OperatorsConfig,
  line: number,
  column: number,
  newBody: any[],
): void {
  if (node instanceof Sk.astnodes.BinOp) {
    collectOperatorTraces(node.left, config, line, column, newBody);
    collectOperatorTraces(node.right, config, line, column, newBody);
  }
  if (node instanceof Sk.astnodes.UnaryOp) {
    collectOperatorTraces(node.operand, config, line, column, newBody);
  }
  if (node instanceof Sk.astnodes.BoolOp) {
    for (const value of node.values ?? []) {
      collectOperatorTraces(value, config, line, column, newBody);
    }
  }
  if (node instanceof Sk.astnodes.Compare) {
    collectOperatorTraces(node.left, config, line, column, newBody);
    for (const comparator of node.comparators ?? []) {
      collectOperatorTraces(comparator, config, line, column, newBody);
    }
  }
}

function extractExpression(statement: any): unknown {
  if (statement instanceof Sk.astnodes.Assign) return statement.value as unknown;
  if (statement instanceof Sk.astnodes.AugAssign) return statement.value as unknown;
  if (statement instanceof Sk.astnodes.Expr) return statement.value as unknown;
  if (statement instanceof Sk.astnodes.Return) return statement.value as unknown;
  if (statement instanceof Sk.astnodes.If) return statement.test as unknown;
  if (statement instanceof Sk.astnodes.While) return statement.test as unknown;
  return null;
}

function makeOperatorTrace(op: string, line: number, column: number): any {
  return astHelpers.makeTraceCall(
    'operator',
    'evaluate',
    [
      astHelpers.makeString(op, line, column),
      astHelpers.makeString(op, line, column),
      astHelpers.makeNumber(line, line, column),
      astHelpers.makeNumber(column, line, column),
    ],
    line,
    column,
  );
}

function buildOpMap(entries: readonly [any, string][]): Map<any, string> {
  return new Map(entries);
}

function extractBinOp(op: any): string {
  const opMap = buildOpMap([
    [Sk.astnodes.Add, '+'],
    [Sk.astnodes.Sub, '-'],
    [Sk.astnodes.Mult, '*'],
    [Sk.astnodes.Div, '/'],
    [Sk.astnodes.FloorDiv, '//'],
    [Sk.astnodes.Mod, '%'],
    [Sk.astnodes.Pow, '**'],
    [Sk.astnodes.LShift, '<<'],
    [Sk.astnodes.RShift, '>>'],
    [Sk.astnodes.BitOr, '|'],
    [Sk.astnodes.BitXor, '^'],
    [Sk.astnodes.BitAnd, '&'],
  ]);
  return opMap.get(op) ?? String(op);
}

function extractCmpOp(op: any): string {
  const opMap = buildOpMap([
    [Sk.astnodes.Eq, '=='],
    [Sk.astnodes.NotEq, '!='],
    [Sk.astnodes.Lt, '<'],
    [Sk.astnodes.LtE, '<='],
    [Sk.astnodes.Gt, '>'],
    [Sk.astnodes.GtE, '>='],
    [Sk.astnodes.Is, 'is'],
    [Sk.astnodes.IsNot, 'is not'],
    [Sk.astnodes.In, 'in'],
    [Sk.astnodes.NotIn, 'not in'],
  ]);
  return opMap.get(op) ?? String(op);
}

function extractUnaryOp(op: any): string {
  const opMap = buildOpMap([
    [Sk.astnodes.UAdd, '+'],
    [Sk.astnodes.USub, '-'],
    [Sk.astnodes.Not, 'not'],
    [Sk.astnodes.Invert, '~'],
  ]);
  return opMap.get(op) ?? String(op);
}

function recurseIntoBody(node: any, config: OperatorsConfig): void {
  instrumentFunctionAndClassBodies(node, config);
  instrumentIfBodies(node, config);
  instrumentForAndWhileBodies(node, config);
  instrumentTryBodies(node, config);
  instrumentWithBodies(node, config);
}

function instrumentFunctionAndClassBodies(node: any, config: OperatorsConfig): void {
  if (node instanceof Sk.astnodes.FunctionDef || node instanceof Sk.astnodes.AsyncFunctionDef) {
    instrumentBody(node.body, config);
    return;
  }

  if (node instanceof Sk.astnodes.ClassDef) {
    instrumentBody(node.body, config);
  }
}

function instrumentIfBodies(node: any, config: OperatorsConfig): void {
  if (!(node instanceof Sk.astnodes.If)) return;
  instrumentBody(node.body, config);
  if (node.orelse) instrumentBody(node.orelse, config);
}

function instrumentForAndWhileBodies(node: any, config: OperatorsConfig): void {
  if (node instanceof Sk.astnodes.For || node instanceof Sk.astnodes.AsyncFor) {
    instrumentBody(node.body, config);
    if (node.orelse) instrumentBody(node.orelse, config);
  }

  if (node instanceof Sk.astnodes.While) {
    instrumentBody(node.body, config);
    if (node.orelse) instrumentBody(node.orelse, config);
  }
}

function instrumentTryBodies(node: any, config: OperatorsConfig): void {
  if (!(node instanceof Sk.astnodes.Try)) return;

  instrumentBody(node.body, config);
  for (const handler of node.handlers ?? []) {
    instrumentBody(handler.body, config);
  }
  if (node.orelse) instrumentBody(node.orelse, config);
  if (node.finalbody) instrumentBody(node.finalbody, config);
}

function instrumentWithBodies(node: any, config: OperatorsConfig): void {
  if (!(node instanceof Sk.astnodes.With)) return;
  instrumentBody(node.body, config);
}

function replaceBodyInPlace(body: any[], newBody: any[]): void {
  body.length = 0;
  for (const statement of newBody) {
    body.push(statement);
  }
}

export default instrumentOperators;

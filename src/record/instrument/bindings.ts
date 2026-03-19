/**
 * @file Binding instrumentation — inject trace calls for variable events.
 *
 * Handles: Assign, AugAssign, Delete.
 * After each assignment, inserts __t__('binding', event, name, value, line, col).
 * For reads, wraps Name(Load) nodes in __r__(name, value, line, col).
 */

/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-explicit-any, functional/prefer-readonly-type, functional/immutable-data */

import type { TracerOptions } from '../types.js';

import astHelpers from './ast-helpers.js';

type BindingsConfig = TracerOptions['bindings'];

function instrumentBindings(ast: any, config: BindingsConfig): void {
  if (!Array.isArray(ast.body)) return;
  instrumentBody(ast.body, config);
}

function instrumentBody(body: any[] | null | undefined, config: BindingsConfig): void {
  if (!body) return;

  const newBody: any[] = [];

  for (const statement of body) {
    instrumentNestedBodies(statement, config);

    if (config.events.read) {
      wrapReadsInStatement(statement, config);
    }

    newBody.push(statement);

    if (statement instanceof Sk.astnodes.Assign && config.kind.assignment) {
      injectAssignTrace(statement, newBody, config);
    }

    if (statement instanceof Sk.astnodes.AugAssign && config.kind.augmented) {
      injectAugAssignTrace(statement, newBody, config);
    }

    if (statement instanceof Sk.astnodes.Delete && config.events.delete) {
      injectDeleteTrace(statement, newBody, config);
    }
  }

  // Replace body in-place

  body.length = 0;
  for (const statement of newBody) {
    body.push(statement);
  }
}

function injectAssignTrace(statement: any, newBody: any[], config: BindingsConfig): void {
  for (const target of statement.targets) {
    for (const name of extractNames(target)) {
      if (!passesFilter(name, config.filter)) continue;

      newBody.push(
        astHelpers.makeTraceCall(
          'binding',
          'assign',
          [
            astHelpers.makeString(name, statement.lineno, statement.col_offset),
            astHelpers.makeName(name, Sk.astnodes.Load, statement.lineno, statement.col_offset),
            astHelpers.makeNumber(statement.lineno, statement.lineno, statement.col_offset),
            astHelpers.makeNumber(statement.col_offset, statement.lineno, statement.col_offset),
          ],
          statement.lineno,
          statement.col_offset,
        ),
      );
    }
  }
}

function injectAugAssignTrace(statement: any, newBody: any[], config: BindingsConfig): void {
  for (const name of extractNames(statement.target)) {
    if (!passesFilter(name, config.filter)) continue;

    newBody.push(
      astHelpers.makeTraceCall(
        'binding',
        'assign',
        [
          astHelpers.makeString(name, statement.lineno, statement.col_offset),
          astHelpers.makeName(name, Sk.astnodes.Load, statement.lineno, statement.col_offset),
          astHelpers.makeNumber(statement.lineno, statement.lineno, statement.col_offset),
          astHelpers.makeNumber(statement.col_offset, statement.lineno, statement.col_offset),
        ],
        statement.lineno,
        statement.col_offset,
      ),
    );
  }
}

function injectDeleteTrace(statement: any, newBody: any[], config: BindingsConfig): void {
  for (const target of statement.targets) {
    for (const name of extractNames(target)) {
      if (!passesFilter(name, config.filter)) continue;

      newBody.push(
        astHelpers.makeTraceCall(
          'binding',
          'delete',
          [
            astHelpers.makeString(name, statement.lineno, statement.col_offset),
            astHelpers.makeNumber(statement.lineno, statement.lineno, statement.col_offset),
            astHelpers.makeNumber(statement.col_offset, statement.lineno, statement.col_offset),
          ],
          statement.lineno,
          statement.col_offset,
        ),
      );
    }
  }
}

function instrumentNestedBodies(node: any, config: BindingsConfig): void {
  instrumentFunctionAndClassBodies(node, config);
  instrumentIfBodies(node, config);
  instrumentForAndWhileBodies(node, config);
  instrumentTryBodies(node, config);
  instrumentWithBodies(node, config);
}

function instrumentFunctionAndClassBodies(node: any, config: BindingsConfig): void {
  if (node instanceof Sk.astnodes.FunctionDef || node instanceof Sk.astnodes.AsyncFunctionDef) {
    instrumentBody(node.body, config);
  }

  if (node instanceof Sk.astnodes.ClassDef) {
    instrumentBody(node.body, config);
  }
}

function instrumentIfBodies(node: any, config: BindingsConfig): void {
  if (!(node instanceof Sk.astnodes.If)) return;

  instrumentBody(node.body, config);
  if (node.orelse) instrumentBody(node.orelse, config);
}

function instrumentForAndWhileBodies(node: any, config: BindingsConfig): void {
  if (node instanceof Sk.astnodes.For || node instanceof Sk.astnodes.AsyncFor) {
    instrumentBody(node.body, config);
    if (node.orelse) instrumentBody(node.orelse, config);
  }

  if (node instanceof Sk.astnodes.While) {
    instrumentBody(node.body, config);
    if (node.orelse) instrumentBody(node.orelse, config);
  }
}

function instrumentTryBodies(node: any, config: BindingsConfig): void {
  if (!(node instanceof Sk.astnodes.Try)) return;

  instrumentBody(node.body, config);
  for (const handler of node.handlers ?? []) {
    instrumentBody(handler.body, config);
  }
  if (node.orelse) instrumentBody(node.orelse, config);
  if (node.finalbody) instrumentBody(node.finalbody, config);
}

function instrumentWithBodies(node: any, config: BindingsConfig): void {
  if (node instanceof Sk.astnodes.With) instrumentBody(node.body, config);
}

function wrapReadsInStatement(node: any, config: BindingsConfig): void {
  if (node instanceof Sk.astnodes.Assign) {
    node.value = wrapReadsInExpression(node.value, config);
  }
  if (node instanceof Sk.astnodes.AugAssign) {
    node.value = wrapReadsInExpression(node.value, config);
  }
  if (node instanceof Sk.astnodes.Expr) {
    node.value = wrapReadsInExpression(node.value, config);
  }
  if (node instanceof Sk.astnodes.Return && node.value) {
    node.value = wrapReadsInExpression(node.value, config);
  }
}

function wrapReadsInExpression(expression: any, config: BindingsConfig): unknown {
  if (!expression) return expression as unknown;

  // Name(Load) → __r__(name, Name(Load), line, col)
  if (expression instanceof Sk.astnodes.Name && expression.ctx === Sk.astnodes.Load) {
    const name = String(expression.id?.v ?? expression.id);
    if (name === '__t__' || name === '__r__') return expression as unknown;
    if (!passesFilter(name, config.filter)) return expression;
    return astHelpers.makeReadWrap(
      name,
      expression,
      expression.lineno,
      expression.col_offset,
    ) as unknown;
  }

  if (expression instanceof Sk.astnodes.BinOp) {
    expression.left = wrapReadsInExpression(expression.left, config);

    expression.right = wrapReadsInExpression(expression.right, config);
  }

  if (expression instanceof Sk.astnodes.UnaryOp) {
    expression.operand = wrapReadsInExpression(expression.operand, config);
  }

  if (expression instanceof Sk.astnodes.Call) {
    const { args: arguments_ } = expression;
    if (Array.isArray(arguments_)) {
      for (const [index, argument] of arguments_.entries()) {
        arguments_[index] = wrapReadsInExpression(argument, config);
      }
    }
  }

  if (expression instanceof Sk.astnodes.Compare) {
    expression.left = wrapReadsInExpression(expression.left, config);
    const { comparators } = expression;
    if (Array.isArray(comparators)) {
      for (const [index, comparator] of comparators.entries()) {
        comparators[index] = wrapReadsInExpression(comparator, config);
      }
    }
  }

  return expression as unknown;
}

function extractNames(target: any): string[] {
  if (target instanceof Sk.astnodes.Name) {
    const name = String(target.id?.v ?? target.id);
    return [name];
  }
  if (target instanceof Sk.astnodes.Tuple || target instanceof Sk.astnodes.List) {
    const names: string[] = [];
    for (const element of target.elts ?? []) {
      names.push(...extractNames(element));
    }
    return names;
  }
  return [];
}

function passesFilter(name: string, filter: readonly string[]): boolean {
  if (filter.length === 0) return true;
  return filter.includes(name);
}

export default instrumentBindings;

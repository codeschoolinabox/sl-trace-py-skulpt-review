/**
 * @file Control flow instrumentation — inject trace calls for control flow events.
 *
 * Handles: If/elif/else (conditional), While (whileLoop), For (forLoop),
 * Break/Continue (jump).
 *
 * Before If/While: inserts __t__('controlFlow', 'test', kind, line, col).
 * At start of each branch body: inserts __t__('controlFlow', 'branch', kind, branchLabel, line, col).
 * At start of loop body: inserts __t__('controlFlow', 'iteration', kind, line, col).
 * Before Break/Continue: inserts __t__('controlFlow', 'jump', jumpType, line, col).
 */

/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-explicit-any, functional/prefer-readonly-type, functional/immutable-data */

import type { TracerOptions } from '../types.js';

import astHelpers from './ast-helpers.js';

type ControlFlowConfig = TracerOptions['controlFlow'];

function instrumentControlFlow(ast: any, config: ControlFlowConfig): void {
  if (!Array.isArray(ast.body)) return;
  instrumentBody(ast.body, config);
}

function instrumentBody(body: any[] | null | undefined, config: ControlFlowConfig): void {
  if (!body) return;
  const newBody: any[] = [];

  for (const statement of body) {
    instrumentNestedBodies(statement, config);

    if (statement instanceof Sk.astnodes.If && config.kind.conditional) {
      handleConditional(statement, newBody, config);
      continue;
    }

    if (statement instanceof Sk.astnodes.While && config.kind.whileLoop) {
      handleWhileLoop(statement, newBody, config);
      continue;
    }

    if (statement instanceof Sk.astnodes.For && config.kind.forLoop) {
      handleForLoop(statement, newBody, config);
      continue;
    }

    newBody.push(statement);
  }

  replaceBodyInPlace(body, newBody);
}

function handleConditional(statement: any, newBody: any[], config: ControlFlowConfig): void {
  if (config.events.test) {
    newBody.push(makeKindTraceCall('test', 'conditional', statement));
  }

  if (config.events.branch) {
    statement.body.unshift(makeBranchTraceCall('if', statement));
    injectElseBranch(statement, config);
  }

  instrumentBody(statement.body, config);
  if (statement.orelse) {
    instrumentBody(statement.orelse, config);
  }

  newBody.push(statement);
}

function injectElseBranch(statement: any, config: ControlFlowConfig): void {
  if (!config.events.branch) return;
  if (!statement.orelse || statement.orelse.length === 0) return;

  // If the orelse is another If (elif), it will be handled by recursion
  const firstOrelse = statement.orelse[0] as unknown;
  if (firstOrelse instanceof Sk.astnodes.If) return;

  statement.orelse.unshift(makeBranchTraceCall('else', statement));
}

function handleWhileLoop(statement: any, newBody: any[], config: ControlFlowConfig): void {
  if (config.events.test) {
    newBody.push(makeKindTraceCall('test', 'whileLoop', statement));
  }

  if (config.events.iteration) {
    statement.body.unshift(makeKindTraceCall('iteration', 'whileLoop', statement));
  }

  if (config.events.jump) {
    instrumentJumps(statement.body);
  }

  instrumentBody(statement.body, config);
  newBody.push(statement);
}

function handleForLoop(statement: any, newBody: any[], config: ControlFlowConfig): void {
  if (config.events.iteration) {
    statement.body.unshift(makeKindTraceCall('iteration', 'forLoop', statement));
  }

  if (config.events.jump) {
    instrumentJumps(statement.body);
  }

  instrumentBody(statement.body, config);
  newBody.push(statement);
}

function makeKindTraceCall(event: string, kind: string, node: any): any {
  return astHelpers.makeTraceCall(
    'controlFlow',
    event,
    [
      astHelpers.makeString(kind, node.lineno, node.col_offset),
      astHelpers.makeNumber(node.lineno, node.lineno, node.col_offset),
      astHelpers.makeNumber(node.col_offset, node.lineno, node.col_offset),
    ],
    node.lineno,
    node.col_offset,
  );
}

function makeBranchTraceCall(branchLabel: string, node: any): any {
  return astHelpers.makeTraceCall(
    'controlFlow',
    'branch',
    [
      astHelpers.makeString('conditional', node.lineno, node.col_offset),
      astHelpers.makeString(branchLabel, node.lineno, node.col_offset),
      astHelpers.makeNumber(node.lineno, node.lineno, node.col_offset),
      astHelpers.makeNumber(node.col_offset, node.lineno, node.col_offset),
    ],
    node.lineno,
    node.col_offset,
  );
}

function instrumentJumps(body: any[]): void {
  const newBody: any[] = [];

  for (const statement of body) {
    if (statement instanceof Sk.astnodes.Break) {
      newBody.push(makeKindTraceCall('jump', 'break', statement));
    }

    if (statement instanceof Sk.astnodes.Continue) {
      newBody.push(makeKindTraceCall('jump', 'continue', statement));
    }

    newBody.push(statement);
  }

  replaceBodyInPlace(body, newBody);
}

function instrumentNestedBodies(node: any, config: ControlFlowConfig): void {
  if (node instanceof Sk.astnodes.FunctionDef || node instanceof Sk.astnodes.AsyncFunctionDef) {
    instrumentBody(node.body, config);
  }
  if (node instanceof Sk.astnodes.ClassDef) {
    instrumentBody(node.body, config);
  }
  if (node instanceof Sk.astnodes.Try) {
    instrumentBody(node.body, config);
    for (const handler of node.handlers ?? []) {
      instrumentBody(handler.body, config);
    }
    if (node.orelse) instrumentBody(node.orelse, config);
    if (node.finalbody) instrumentBody(node.finalbody, config);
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

export default instrumentControlFlow;

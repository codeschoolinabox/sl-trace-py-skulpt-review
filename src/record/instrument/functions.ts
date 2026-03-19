/**
 * @file Function instrumentation — inject trace calls for function events.
 *
 * Handles: FunctionDef definition, Return tracing, Call tracing.
 * After each FunctionDef, inserts __t__('function', 'definition', name, line, col).
 * Before each Return, inserts __t__('function', 'return', name, value, line, col).
 * Around Call expressions, inserts __t__('function', 'call', name, line, col).
 */

/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-explicit-any, functional/prefer-readonly-type, functional/immutable-data */

import type { TracerOptions } from '../types.js';

import astHelpers from './ast-helpers.js';

type FunctionsConfig = TracerOptions['functions'];

function instrumentFunctions(ast: any, config: FunctionsConfig): void {
  if (!Array.isArray(ast.body)) return;
  instrumentBody(ast.body, config, null);
}

function instrumentBody(
  body: any[] | null | undefined,
  config: FunctionsConfig,
  enclosingFunctionName: string | null,
): void {
  if (!body) return;
  const newBody: any[] = [];

  for (const statement of body) {
    // Recurse into nested bodies first
    instrumentNestedBodies(statement, config, enclosingFunctionName);

    if (handleFunctionDefinitionTracing(statement, config, newBody)) continue;
    handleCallExpressionTracing(statement, config, newBody);
    newBody.push(statement);
  }

  // Replace body in-place
  body.length = 0;
  for (const statement of newBody) {
    body.push(statement);
  }
}

function handleFunctionDefinitionTracing(
  statement: any,
  config: FunctionsConfig,
  newBody: any[],
): boolean {
  if (!isFunctionDefine(statement)) return false;

  const name = extractFunctionName(statement);

  // Instrument return tracing and nested calls regardless of whether we record the definition event.
  instrumentFunctionBody(statement, config);

  if (config.kind.function && config.events.definition && passesFilter(name, config.filter)) {
    newBody.push(
      statement,
      astHelpers.makeTraceCall(
        'function',
        'definition',
        [
          astHelpers.makeString(name, statement.lineno, statement.col_offset),
          astHelpers.makeNumber(statement.lineno, statement.lineno, statement.col_offset),
          astHelpers.makeNumber(statement.col_offset, statement.lineno, statement.col_offset),
        ],
        statement.lineno,
        statement.col_offset,
      ),
    );
    return true;
  }

  newBody.push(statement);
  return true;
}

function handleCallExpressionTracing(
  statement: any,
  config: FunctionsConfig,
  newBody: any[],
): void {
  if (!config.events.call) return;
  if (!(statement instanceof Sk.astnodes.Expr)) return;
  if (!(statement.value instanceof Sk.astnodes.Call)) return;

  const callName = extractCallName(statement.value);
  if (!callName || !passesFilter(callName, config.filter)) return;

  newBody.push(
    astHelpers.makeTraceCall(
      'function',
      'call',
      [
        astHelpers.makeString(callName, statement.lineno, statement.col_offset),
        astHelpers.makeNumber(statement.lineno, statement.lineno, statement.col_offset),
        astHelpers.makeNumber(statement.col_offset, statement.lineno, statement.col_offset),
      ],
      statement.lineno,
      statement.col_offset,
    ),
  );
}

function instrumentFunctionBody(functionDefine: any, config: FunctionsConfig): void {
  const name = extractFunctionName(functionDefine);
  const body = functionDefine.body as unknown[] | null | undefined;

  if (!body) return;

  if (config.events.return) {
    instrumentReturns(body as any[], config, name);
  }

  // Process the function body for nested definitions, calls, and further nesting
  instrumentBody(body as any[], config, name);
}

function instrumentReturns(
  body: any[] | null | undefined,
  config: FunctionsConfig,
  functionName: string,
): void {
  if (!body) return;
  const newBody: any[] = [];

  for (const statement of body) {
    if (statement instanceof Sk.astnodes.Return && passesFilter(functionName, config.filter)) {
      // Inject trace call before return
      newBody.push(
        astHelpers.makeTraceCall(
          'function',
          'return',
          [
            astHelpers.makeString(functionName, statement.lineno, statement.col_offset),
            astHelpers.makeNumber(statement.lineno, statement.lineno, statement.col_offset),
            astHelpers.makeNumber(statement.col_offset, statement.lineno, statement.col_offset),
          ],
          statement.lineno,
          statement.col_offset,
        ),
      );
    }

    newBody.push(statement);
  }

  // Replace body in-place
  body.length = 0;
  for (const statement of newBody) {
    body.push(statement);
  }
}

function instrumentNestedBodies(
  node: any,
  config: FunctionsConfig,
  enclosingFunctionName: string | null,
): void {
  instrumentIfBodies(node, config, enclosingFunctionName);
  instrumentForAndWhileBodies(node, config, enclosingFunctionName);
  instrumentTryBodies(node, config, enclosingFunctionName);
  instrumentWithBodies(node, config, enclosingFunctionName);
  instrumentClassDefinitionBodies(node, config, enclosingFunctionName);
}

function instrumentIfBodies(
  node: any,
  config: FunctionsConfig,
  enclosingFunctionName: string | null,
): void {
  if (!(node instanceof Sk.astnodes.If)) return;
  instrumentBody(node.body, config, enclosingFunctionName);
  if (node.orelse) instrumentBody(node.orelse, config, enclosingFunctionName);
}

function instrumentForAndWhileBodies(
  node: any,
  config: FunctionsConfig,
  enclosingFunctionName: string | null,
): void {
  if (node instanceof Sk.astnodes.For || node instanceof Sk.astnodes.AsyncFor) {
    instrumentBody(node.body, config, enclosingFunctionName);
    if (node.orelse) instrumentBody(node.orelse, config, enclosingFunctionName);
  }

  if (node instanceof Sk.astnodes.While) {
    instrumentBody(node.body, config, enclosingFunctionName);
    if (node.orelse) instrumentBody(node.orelse, config, enclosingFunctionName);
  }
}

function instrumentTryBodies(
  node: any,
  config: FunctionsConfig,
  enclosingFunctionName: string | null,
): void {
  if (!(node instanceof Sk.astnodes.Try)) return;

  instrumentBody(node.body, config, enclosingFunctionName);
  for (const handler of node.handlers ?? []) {
    instrumentBody(handler.body, config, enclosingFunctionName);
  }
  if (node.orelse) instrumentBody(node.orelse, config, enclosingFunctionName);
  if (node.finalbody) instrumentBody(node.finalbody, config, enclosingFunctionName);
}

function instrumentWithBodies(
  node: any,
  config: FunctionsConfig,
  enclosingFunctionName: string | null,
): void {
  if (!(node instanceof Sk.astnodes.With)) return;
  instrumentBody(node.body, config, enclosingFunctionName);
}

function instrumentClassDefinitionBodies(
  node: any,
  config: FunctionsConfig,
  enclosingFunctionName: string | null,
): void {
  if (!(node instanceof Sk.astnodes.ClassDef)) return;
  instrumentBody(node.body, config, enclosingFunctionName);
}

function isFunctionDefine(node: any): boolean {
  return node instanceof Sk.astnodes.FunctionDef || node instanceof Sk.astnodes.AsyncFunctionDef;
}

function extractFunctionName(functionDefine: any): string {
  // Sk.astnodes.FunctionDef.name.v is `any` in our Skulpt typing. Always coerce to string.
  return String(functionDefine.name?.v ?? functionDefine.name);
}

function extractCallName(callNode: any): string | null {
  // Simple function call: foo()
  if (callNode.func instanceof Sk.astnodes.Name) {
    return String(callNode.func.id?.v ?? callNode.func.id);
  }
  // Method call: obj.method() — use the method name
  if (callNode.func instanceof Sk.astnodes.Attribute) {
    return String(callNode.func.attr?.v ?? callNode.func.attr);
  }
  return null;
}

function passesFilter(name: string, filter: readonly string[]): boolean {
  if (filter.length === 0) return true;
  return filter.includes(name);
}

export default instrumentFunctions;

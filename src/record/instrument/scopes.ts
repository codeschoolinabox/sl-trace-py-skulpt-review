/**
 * @file Scope instrumentation — inject trace calls for scope enter/exit events.
 *
 * Handles: module, function, class, comprehension scopes.
 * At body start: inserts __t__('scope', 'enter', scopeType, scopeName, line, col).
 * At body end: inserts __t__('scope', 'exit', scopeType, scopeName, line, col).
 */

/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-explicit-any, functional/prefer-readonly-type, functional/immutable-data */

import type { TracerOptions } from '../types.js';

import astHelpers from './ast-helpers.js';

type ScopesConfig = TracerOptions['scopes'];

function instrumentScopes(ast: any, config: ScopesConfig): void {
  // Module scope
  if (config.kind.module && Array.isArray(ast.body)) {
    injectScopeEvents(ast.body, config, 'module', '<module>', 1, 0);
  }

  if (Array.isArray(ast.body)) {
    instrumentBody(ast.body, config);
  }
}

function instrumentBody(body: any[] | null | undefined, config: ScopesConfig): void {
  if (!body) return;
  for (const statement of body) {
    // Function scope
    if (isFunctionDefinition(statement) && config.kind.function) {
      const name = extractName(statement);
      injectScopeEvents(
        statement.body,
        config,
        'function',
        name,
        statement.lineno,
        statement.col_offset,
      );
    }

    // Class scope
    if (statement instanceof Sk.astnodes.ClassDef && config.kind.class) {
      const name = extractName(statement);
      injectScopeEvents(
        statement.body,
        config,
        'class',
        name,
        statement.lineno,
        statement.col_offset,
      );
    }

    // Recurse into nested bodies
    recurseIntoBody(statement, config);
  }
}

function injectScopeEvents(
  body: any[] | null | undefined,
  config: ScopesConfig,
  scopeType: string,
  scopeName: string,
  line: number,
  column: number,
): void {
  if (!body) return;
  if (config.events.enter) {
    body.unshift(makeScopeTraceCall('enter', scopeType, scopeName, line, column));
  }

  if (config.events.exit) {
    body.push(makeScopeTraceCall('exit', scopeType, scopeName, line, column));
  }
}

function makeScopeTraceCall(
  event: string,
  scopeType: string,
  scopeName: string,
  line: number,
  column: number,
): any {
  return astHelpers.makeTraceCall(
    'scope',
    event,
    [
      astHelpers.makeString(scopeType, line, column),
      astHelpers.makeString(scopeName, line, column),
      astHelpers.makeNumber(line, line, column),
      astHelpers.makeNumber(column, line, column),
    ],
    line,
    column,
  );
}

function recurseIntoBody(node: any, config: ScopesConfig): void {
  instrumentFunctionAndClassBodies(node, config);
  instrumentIfBodies(node, config);
  instrumentForAndWhileBodies(node, config);
  instrumentTryBodies(node, config);
  instrumentWithBodies(node, config);
}

function instrumentFunctionAndClassBodies(node: any, config: ScopesConfig): void {
  if (isFunctionDefinition(node)) {
    instrumentBody(node.body, config);
    return;
  }

  if (node instanceof Sk.astnodes.ClassDef) {
    instrumentBody(node.body, config);
  }
}

function instrumentIfBodies(node: any, config: ScopesConfig): void {
  if (!(node instanceof Sk.astnodes.If)) return;
  instrumentBody(node.body, config);
  if (node.orelse) instrumentBody(node.orelse, config);
}

function instrumentForAndWhileBodies(node: any, config: ScopesConfig): void {
  if (node instanceof Sk.astnodes.For || node instanceof Sk.astnodes.AsyncFor) {
    instrumentBody(node.body, config);
    if (node.orelse) instrumentBody(node.orelse, config);
  }

  if (node instanceof Sk.astnodes.While) {
    instrumentBody(node.body, config);
    if (node.orelse) instrumentBody(node.orelse, config);
  }
}

function instrumentTryBodies(node: any, config: ScopesConfig): void {
  if (!(node instanceof Sk.astnodes.Try)) return;

  instrumentBody(node.body, config);
  for (const handler of node.handlers ?? []) {
    instrumentBody(handler.body, config);
  }
  if (node.orelse) instrumentBody(node.orelse, config);
  if (node.finalbody) instrumentBody(node.finalbody, config);
}

function instrumentWithBodies(node: any, config: ScopesConfig): void {
  if (!(node instanceof Sk.astnodes.With)) return;
  instrumentBody(node.body, config);
}

function isFunctionDefinition(node: any): boolean {
  return node instanceof Sk.astnodes.FunctionDef || node instanceof Sk.astnodes.AsyncFunctionDef;
}

function extractName(node: any): string {
  // Sk.astnodes.FunctionDef.name.v is `any` in our Skulpt typing.
  return String(node.name?.v ?? node.name);
}

export default instrumentScopes;

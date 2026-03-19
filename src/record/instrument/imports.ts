/**
 * @file Import instrumentation — inject trace calls for import events.
 *
 * Handles: Import, ImportFrom.
 * After each import statement: inserts __t__('import', 'import', moduleName, names, line, col).
 */

/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-explicit-any, functional/prefer-readonly-type, functional/immutable-data */

import type { TracerOptions } from '../types.js';

import astHelpers from './ast-helpers.js';

type ImportsConfig = TracerOptions['imports'];

function instrumentImports(ast: any, config: ImportsConfig): void {
  instrumentBody(ast.body, config);
}

function instrumentBody(body: any[], config: ImportsConfig): void {
  const newBody: any[] = [];

  for (const statement of body) {
    recurseIntoBody(statement, config);

    newBody.push(statement);

    if (statement instanceof Sk.astnodes.Import && config.import) {
      const moduleName = extractAliasNames(statement);
      newBody.push(
        astHelpers.makeTraceCall(
          'import',
          'import',
          [
            astHelpers.makeString(moduleName, statement.lineno, statement.col_offset),
            astHelpers.makeString(moduleName, statement.lineno, statement.col_offset),
            astHelpers.makeNumber(statement.lineno, statement.lineno, statement.col_offset),
            astHelpers.makeNumber(statement.col_offset, statement.lineno, statement.col_offset),
          ],
          statement.lineno,
          statement.col_offset,
        ),
      );
    }

    if (statement instanceof Sk.astnodes.ImportFrom && config.fromImport) {
      const moduleName = extractFromImportModule(statement);
      const names = extractAliasNames(statement);
      newBody.push(
        astHelpers.makeTraceCall(
          'import',
          'import',
          [
            astHelpers.makeString(moduleName, statement.lineno, statement.col_offset),
            astHelpers.makeString(names, statement.lineno, statement.col_offset),
            astHelpers.makeNumber(statement.lineno, statement.lineno, statement.col_offset),
            astHelpers.makeNumber(statement.col_offset, statement.lineno, statement.col_offset),
          ],
          statement.lineno,
          statement.col_offset,
        ),
      );
    }
  }

  replaceBodyInPlace(body, newBody);
}

function extractAliasNames(importNode: any): string {
  if (!importNode.names) return '';
  const names = importNode.names as unknown[];
  if (names.length === 0) return '';

  return names.map((alias: any) => String(alias.name?.v ?? alias.name ?? '')).join(',');
}

function extractFromImportModule(importNode: any): string {
  return String(importNode.module?.v ?? importNode.module ?? '');
}

function recurseIntoBody(node: any, config: ImportsConfig): void {
  instrumentFunctionAndClassBodies(node, config);
  instrumentIfBodies(node, config);
  instrumentForAndWhileBodies(node, config);
  instrumentTryBodies(node, config);
  instrumentWithBodies(node, config);
}

function instrumentFunctionAndClassBodies(node: any, config: ImportsConfig): void {
  if (node instanceof Sk.astnodes.FunctionDef || node instanceof Sk.astnodes.AsyncFunctionDef) {
    instrumentBody(node.body, config);
    return;
  }

  if (node instanceof Sk.astnodes.ClassDef) {
    instrumentBody(node.body, config);
  }
}

function instrumentIfBodies(node: any, config: ImportsConfig): void {
  if (!(node instanceof Sk.astnodes.If)) return;
  instrumentBody(node.body, config);
  if (node.orelse) instrumentBody(node.orelse, config);
}

function instrumentForAndWhileBodies(node: any, config: ImportsConfig): void {
  if (node instanceof Sk.astnodes.For || node instanceof Sk.astnodes.AsyncFor) {
    instrumentBody(node.body, config);
    if (node.orelse) instrumentBody(node.orelse, config);
  }

  if (node instanceof Sk.astnodes.While) {
    instrumentBody(node.body, config);
    if (node.orelse) instrumentBody(node.orelse, config);
  }
}

function instrumentTryBodies(node: any, config: ImportsConfig): void {
  if (!(node instanceof Sk.astnodes.Try)) return;
  instrumentBody(node.body, config);
  for (const handler of node.handlers ?? []) {
    instrumentBody(handler.body, config);
  }
  if (node.orelse) instrumentBody(node.orelse, config);
  if (node.finalbody) instrumentBody(node.finalbody, config);
}

function instrumentWithBodies(node: any, config: ImportsConfig): void {
  if (!(node instanceof Sk.astnodes.With)) return;
  instrumentBody(node.body, config);
}

function replaceBodyInPlace(body: any[], newBody: any[]): void {
  body.length = 0;
  for (const statement of newBody) {
    body.push(statement);
  }
}

export default instrumentImports;

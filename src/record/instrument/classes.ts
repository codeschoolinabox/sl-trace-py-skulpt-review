/**
 * @file Class instrumentation — inject trace calls for class events.
 *
 * Handles: ClassDef definition, decorator detection.
 * After ClassDef: inserts __t__('class', 'definition', name, line, col).
 */

/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-explicit-any, functional/prefer-readonly-type, functional/immutable-data */

import type { TracerOptions } from '../types.js';

import astHelpers from './ast-helpers.js';

type ClassesConfig = TracerOptions['classes'];

function instrumentClasses(ast: any, config: ClassesConfig): void {
  if (!Array.isArray(ast.body)) return;
  instrumentBody(ast.body, config);
}

function instrumentBody(body: any[] | null | undefined, config: ClassesConfig): void {
  if (!body) return;
  const newBody: any[] = [];

  for (const statement of body) {
    recurseIntoBody(statement, config);

    newBody.push(statement);

    if (statement instanceof Sk.astnodes.ClassDef && config.definition) {
      const name = extractName(statement);
      newBody.push(
        astHelpers.makeTraceCall(
          'class',
          'definition',
          [
            astHelpers.makeString(name, statement.lineno, statement.col_offset),
            astHelpers.makeString(extractBases(statement), statement.lineno, statement.col_offset),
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

function extractName(node: any): string {
  // Sk.astnodes.ClassDef.name.v is `any` in our Skulpt typing. Always coerce to string.
  return String(node.name?.v ?? node.name);
}

function extractBases(classDefinition: any): string {
  if (!classDefinition.bases || classDefinition.bases.length === 0) return '';

  const bases = classDefinition.bases as unknown[];
  return bases.map((base: any) => String(base.id?.v ?? base.id ?? base.attr?.v ?? '')).join(',');
}

function recurseIntoBody(node: any, config: ClassesConfig): void {
  instrumentFunctionAndClassBodies(node, config);
  instrumentIfBodies(node, config);
  instrumentForAndWhileBodies(node, config);
  instrumentTryBodies(node, config);
  instrumentWithBodies(node, config);
}

function instrumentFunctionAndClassBodies(node: any, config: ClassesConfig): void {
  if (node instanceof Sk.astnodes.FunctionDef || node instanceof Sk.astnodes.AsyncFunctionDef) {
    instrumentBody(node.body, config);
    return;
  }

  if (node instanceof Sk.astnodes.ClassDef) {
    instrumentBody(node.body, config);
  }
}

function instrumentIfBodies(node: any, config: ClassesConfig): void {
  if (!(node instanceof Sk.astnodes.If)) return;
  instrumentBody(node.body, config);
  if (node.orelse) instrumentBody(node.orelse, config);
}

function instrumentForAndWhileBodies(node: any, config: ClassesConfig): void {
  if (node instanceof Sk.astnodes.For || node instanceof Sk.astnodes.AsyncFor) {
    instrumentBody(node.body, config);
    if (node.orelse) instrumentBody(node.orelse, config);
  }

  if (node instanceof Sk.astnodes.While) {
    instrumentBody(node.body, config);
    if (node.orelse) instrumentBody(node.orelse, config);
  }
}

function instrumentTryBodies(node: any, config: ClassesConfig): void {
  if (!(node instanceof Sk.astnodes.Try)) return;

  instrumentBody(node.body, config);
  for (const handler of node.handlers ?? []) {
    instrumentBody(handler.body, config);
  }
  if (node.orelse) instrumentBody(node.orelse, config);
  if (node.finalbody) instrumentBody(node.finalbody, config);
}

function instrumentWithBodies(node: any, config: ClassesConfig): void {
  if (!(node instanceof Sk.astnodes.With)) return;
  instrumentBody(node.body, config);
}

function replaceBodyInPlace(body: any[], newBody: any[]): void {
  body.length = 0;
  for (const statement of newBody) {
    body.push(statement);
  }
}

export default instrumentClasses;

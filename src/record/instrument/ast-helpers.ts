/**
 * @file Helper functions for constructing Skulpt AST nodes.
 *
 * These create properly-formed AST nodes that the Skulpt compiler understands.
 * Key learnings from Sprint 0:
 *   - Name.id must be Sk.builtin.str, not plain string
 *   - context must be the constructor FUNCTION (Sk.astnodes.Load), not an instance
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

function makeString(value: string, line: number, column: number): any {
  return new Sk.astnodes.Str(new Sk.builtin.str(value), line, column);
}

function makeNumber(value: number, line: number, column: number): any {
  return new Sk.astnodes.Num(value, line, column);
}

function makeName(id: string, context: any, line: number, column: number): any {
  return new Sk.astnodes.Name(new Sk.builtin.str(id), context, line, column);
}

function makeCall(
  functionName: string,
  callArguments: readonly unknown[],
  line: number,
  column: number,
): any {
  return new Sk.astnodes.Call(
    makeName(functionName, Sk.astnodes.Load, line, column),
    [...callArguments],
    [],
    line,
    column,
  );
}

function makeExpressionStatement(value: any, line: number, column: number): any {
  return new Sk.astnodes.Expr(value, line, column);
}

function makeTraceCall(
  category: string,
  event: string,
  extraArguments: readonly unknown[],
  line: number,
  column: number,
): any {
  return makeExpressionStatement(
    makeCall(
      '__t__',
      [makeString(category, line, column), makeString(event, line, column), ...extraArguments],
      line,
      column,
    ),
    line,
    column,
  );
}

function makeReadWrap(variableName: string, nameNode: any, line: number, column: number): any {
  return makeCall(
    '__r__',
    [
      makeString(variableName, line, column),
      nameNode,
      makeNumber(line, line, column),
      makeNumber(column, line, column),
    ],
    line,
    column,
  );
}

const astHelpers = {
  makeString,
  makeNumber,
  makeName,
  makeCall,
  makeExpressionStatement,
  makeTraceCall,
  makeReadWrap,
};

export default astHelpers;

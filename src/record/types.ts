/**
 * @file Internal types for the py:skulpt tracer.
 *
 * TracerOptions must match options.schema.json.
 * TraceStep extends StepCore with category-discriminated detail.
 */

import type { StepCore } from '@study-lenses/tracing';

// === JSON-safe value type ===

export type JSONValue =
  | string
  | number
  | boolean
  | null
  | readonly JSONValue[]
  | { readonly [key: string]: JSONValue };

// === Tracer Options (matches options.schema.json) ===

export type TracerOptions = {
  readonly bindings: {
    readonly kind: {
      readonly assignment: boolean;
      readonly augmented: boolean;
      readonly annotation: boolean;
      readonly unpacking: boolean;
      readonly global: boolean;
      readonly nonlocal: boolean;
      readonly walrus: boolean;
    };
    readonly events: {
      readonly create: boolean;
      readonly assign: boolean;
      readonly read: boolean;
      readonly delete: boolean;
    };
    readonly filter: readonly string[];
  };
  readonly functions: {
    readonly kind: {
      readonly function: boolean;
      readonly lambda: boolean;
      readonly method: boolean;
      readonly classmethod: boolean;
      readonly staticmethod: boolean;
      readonly builtin: boolean;
      readonly generator: boolean;
      readonly asyncFunction: boolean;
      readonly asyncGenerator: boolean;
    };
    readonly events: {
      readonly definition: boolean;
      readonly call: boolean;
      readonly arguments: boolean;
      readonly return: boolean;
      readonly yield: boolean;
      readonly yieldFrom: boolean;
      readonly await: boolean;
    };
    readonly filter: readonly string[];
  };
  readonly controlFlow: {
    readonly kind: {
      readonly conditional: boolean;
      readonly whileLoop: boolean;
      readonly forLoop: boolean;
      readonly comprehension: boolean;
      readonly match: boolean;
      readonly assert: boolean;
      readonly pass: boolean;
      readonly withStatement: boolean;
    };
    readonly events: {
      readonly test: boolean;
      readonly branch: boolean;
      readonly iteration: boolean;
      readonly jump: boolean;
    };
  };
  readonly scopes: {
    readonly kind: {
      readonly module: boolean;
      readonly function: boolean;
      readonly class: boolean;
      readonly comprehension: boolean;
    };
    readonly events: {
      readonly enter: boolean;
      readonly exit: boolean;
    };
  };
  readonly errorHandling: {
    readonly raise: boolean;
    readonly try: boolean;
    readonly except: boolean;
    readonly finally: boolean;
    readonly callstack: boolean;
  };
  readonly classes: {
    readonly definition: boolean;
    readonly inheritance: boolean;
    readonly instantiation: boolean;
    readonly decorator: boolean;
    readonly methodResolution: boolean;
  };
  readonly operators: {
    readonly arithmetic: boolean;
    readonly comparison: boolean;
    readonly logical: boolean;
    readonly bitwise: boolean;
    readonly unary: boolean;
  };
  readonly dataStructures: {
    readonly literals: boolean;
    readonly comprehensions: boolean;
    readonly slicing: boolean;
    readonly indexing: boolean;
    readonly mutation: boolean;
  };
  readonly properties: {
    readonly access: boolean;
    readonly assign: boolean;
    readonly delete: boolean;
    readonly descriptors: boolean;
  };
  readonly imports: {
    readonly import: boolean;
    readonly fromImport: boolean;
    readonly importAs: boolean;
  };
  readonly expressions: {
    readonly ternary: boolean;
    readonly fstring: boolean;
    readonly stringOps: boolean;
  };
};

// === Detail types per category ===

export type BindingDetail = {
  readonly name: string;
  readonly value: JSONValue;
  readonly kind?: string;
  readonly op?: string;
};

export type FunctionDetail = {
  readonly name: string;
  readonly args?: readonly JSONValue[];
  readonly returnValue?: JSONValue;
};

export type ControlFlowDetail = {
  readonly kind: string;
  readonly result?: boolean;
  readonly iteration?: number;
};

export type ScopeDetail = {
  readonly scopeType: string;
  readonly scopeName: string;
};

export type ErrorDetail = {
  readonly errorType: string;
  readonly message: string;
  readonly stack?: readonly string[];
};

export type ClassDetail = {
  readonly name: string;
  readonly bases?: readonly string[];
};

export type OperatorDetail = {
  readonly op: string;
  readonly operands: readonly JSONValue[];
  readonly result: JSONValue;
};

export type DataDetail = {
  readonly kind: string;
  readonly value: JSONValue;
};

export type PropertyDetail = {
  readonly object: string;
  readonly attr: string;
  readonly value?: JSONValue;
};

export type ImportDetail = {
  readonly module: string;
  readonly names?: readonly string[];
};

export type ExpressionDetail = {
  readonly kind: string;
  readonly value: JSONValue;
};

// === TraceStep: discriminated union on category ===

export type TraceStep = StepCore &
  (
    | {
        readonly category: 'binding';
        readonly event: 'create' | 'assign' | 'read' | 'delete';
        readonly detail: BindingDetail;
      }
    | {
        readonly category: 'function';
        readonly event:
          | 'definition'
          | 'call'
          | 'arguments'
          | 'return'
          | 'yield'
          | 'yieldFrom'
          | 'await';
        readonly detail: FunctionDetail;
      }
    | {
        readonly category: 'controlFlow';
        readonly event: 'test' | 'branch' | 'iteration' | 'jump';
        readonly detail: ControlFlowDetail;
      }
    | {
        readonly category: 'scope';
        readonly event: 'enter' | 'exit';
        readonly detail: ScopeDetail;
      }
    | {
        readonly category: 'error';
        readonly event: 'raise' | 'try' | 'except' | 'finally';
        readonly detail: ErrorDetail;
      }
    | {
        readonly category: 'class';
        readonly event: 'definition' | 'instantiation';
        readonly detail: ClassDetail;
      }
    | {
        readonly category: 'operator';
        readonly event: 'evaluate';
        readonly detail: OperatorDetail;
      }
    | {
        readonly category: 'data';
        readonly event: 'literal' | 'slice' | 'index' | 'mutate';
        readonly detail: DataDetail;
      }
    | {
        readonly category: 'property';
        readonly event: 'access' | 'assign' | 'delete';
        readonly detail: PropertyDetail;
      }
    | {
        readonly category: 'import';
        readonly event: 'import';
        readonly detail: ImportDetail;
      }
    | {
        readonly category: 'expression';
        readonly event: 'evaluate';
        readonly detail: ExpressionDetail;
      }
  );

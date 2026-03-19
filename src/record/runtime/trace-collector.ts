/**
 * @file Factory for __t__ and __r__ Skulpt builtins + step accumulation.
 *
 * Creates the trace-collecting builtins, registers them in Sk.builtins,
 * and returns the accumulated steps array after execution.
 */

/* eslint-disable @typescript-eslint/no-unsafe-assignment, functional/immutable-data, functional/prefer-readonly-type, @typescript-eslint/no-base-to-string */

import type { MetaConfig } from '@study-lenses/tracing';
import { LimitExceededError } from '@study-lenses/tracing';

import type { JSONValue, TraceStep } from '../types.js';

import mapSkulptLocation from './map-skulpt-location.js';
import serializeValue from './serialize-value.js';

type MutableStep = {
  readonly step: number;
  readonly loc: ReturnType<typeof mapSkulptLocation>;
  readonly category: string;
  readonly event: string;
  readonly detail: Record<string, JSONValue>;
};

function pushStep(
  steps: MutableStep[],
  meta: MetaConfig,
  stepCount: { value: number },
  category: string,
  event: string,
  detail: Record<string, JSONValue>,
  line: number,
  column: number,
): void {
  stepCount.value += 1;

  if (meta.max.steps !== null && stepCount.value > meta.max.steps) {
    throw new LimitExceededError(
      `Trace exceeded maximum steps (${String(meta.max.steps)})`,
      'steps',
      stepCount.value,
    );
  }

  steps.push({
    step: stepCount.value,
    loc: mapSkulptLocation(line, column),
    category,
    event,
    detail,
  });
}

function uninstallBuiltins(): void {
  delete Sk.builtins['__t__'];

  delete Sk.builtins['__r__'];
}

function createTraceCollector(meta: MetaConfig): {
  readonly install: () => void;
  readonly uninstall: () => void;
  readonly getSteps: () => readonly TraceStep[];
} {
  const steps: MutableStep[] = [];
  const stepCount = { value: 0 };

  function traceBuiltin(...pyArguments: readonly unknown[]): unknown {
    const remapped = pyArguments.map((argument) => Sk.ffi.remapToJs(argument) as JSONValue);
    const category = String(remapped[0] ?? '');
    const event = String(remapped[1] ?? '');
    const line = typeof remapped[4] === 'number' ? remapped[4] : 1;
    const column = typeof remapped[5] === 'number' ? remapped[5] : 0;

    const detail: Record<string, JSONValue> = {};
    if (remapped[2] != null) {
      detail['name'] = String(remapped[2]);
    }
    if (remapped[3] != null) {
      detail['value'] = remapped[3];
    }

    pushStep(steps, meta, stepCount, category, event, detail, line, column);

    return Sk.builtin.none.none$;
  }

  function readBuiltin(
    pyName: unknown,
    pyValue: unknown,
    pyLine: unknown,
    pyColumn: unknown,
  ): unknown {
    const name = String(Sk.ffi.remapToJs(pyName) as string);
    const value = serializeValue(pyValue);
    const line = Number(Sk.ffi.remapToJs(pyLine) as number) || 1;
    const column = Number(Sk.ffi.remapToJs(pyColumn) as number) || 0;

    pushStep(steps, meta, stepCount, 'binding', 'read', { name, value }, line, column);

    return pyValue;
  }

  function install(): void {
    Sk.builtins['__t__'] = new Sk.builtin.func(traceBuiltin);
    Sk.builtins['__r__'] = new Sk.builtin.func(readBuiltin);
  }

  function getSteps(): readonly TraceStep[] {
    return steps as unknown as readonly TraceStep[];
  }

  return { install, uninstall: uninstallBuiltins, getSteps };
}

export default createTraceCollector;

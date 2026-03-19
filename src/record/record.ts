/**
 * @file RecordFunction — instrument + execute Python code via Skulpt, return steps.
 *
 * Pipeline:
 *   1. Register __t__/__r__ builtins
 *   2. Monkey-patch Sk.astFromParse to inject trace AST nodes
 *   3. Sk.compile() uses our patched AST -> symtable -> Compiler.cmod
 *   4. Execute compiled code
 *   5. Collect and freeze steps
 *
 * Throws ParseError | RuntimeError | LimitExceededError on failure.
 */

/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/unbound-method */

import type { MetaConfig } from '@study-lenses/tracing';

import deepFreezeInPlace from '../utils/deep-freeze-in-place.js';

import instrumentAst from './instrument/index.js';
import mapSkulptError from './runtime/map-skulpt-error.js';
import createTraceCollector from './runtime/trace-collector.js';
import type { TracerOptions, TraceStep } from './types.js';

async function record(
  code: string,
  config: { readonly meta: MetaConfig; readonly options: TracerOptions },
): Promise<readonly TraceStep[]> {
  const { meta, options } = config;

  // 1. Configure Skulpt
  Sk.configure({
    output() {
      /* discard stdout */
    },
    __future__: Sk.python3,
    ...(meta.max.time == null ? {} : { execLimit: meta.max.time }),
  });

  // 2. Create trace collector and install builtins
  const collector = createTraceCollector(meta);
  collector.install();

  // 3. Monkey-patch Sk.astFromParse to inject instrumentation
  const originalAstFromParse = Sk.astFromParse;
  // eslint-disable-next-line functional/immutable-data
  Sk.astFromParse = function astFromParse(
    this: unknown,
    cst: unknown,
    filename: string,
    flags?: number,
  ) {
    // Skulpt relies on `this` when building AST nodes; preserve it by calling with `Sk`.
    const ast = originalAstFromParse.call(Sk, cst, filename, flags);
    instrumentAst(ast, options);
    return ast;
  };

  try {
    // 4. Execute — Sk.compile is called internally by importMainWithBody
    //    which will use our patched astFromParse
    await Sk.misceval.asyncToPromise(
      // eslint-disable-next-line arrow-body-style -- must be a block to avoid returning `any`
      () => {
        Sk.importMainWithBody('<trace>', false, code, true);
      },
    );
  } catch (error: unknown) {
    throw mapSkulptError(error);
  } finally {
    // 5. Always restore and uninstall
    // eslint-disable-next-line functional/immutable-data
    Sk.astFromParse = originalAstFromParse;
    collector.uninstall();
  }

  // 6. Freeze and return steps
  const steps = collector.getSteps();
  deepFreezeInPlace(steps);
  return steps;
}

export default record;

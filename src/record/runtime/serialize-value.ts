/**
 * @file Convert Skulpt Python values to JSON-safe JavaScript values.
 *
 * Uses Sk.ffi.remapToJs for basic types, with depth limiting for nested structures.
 */

/* eslint-disable @typescript-eslint/no-unsafe-assignment, sonarjs/function-return-type */

import type { JSONValue } from '../types.js';

const MAX_DEPTH = 5;
const MAX_STRING_LENGTH = 200;

function serializeValue(pyObject: unknown, depth = 0): JSONValue {
  if (depth > MAX_DEPTH) return '<nested>';

  try {
    const jsValue = Sk.ffi.remapToJs(pyObject);
    return sanitize(jsValue, depth);
  } catch {
    return '<unserializable>';
  }
}

function sanitize(value: unknown, depth: number): JSONValue {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : String(value);
  }
  if (typeof value === 'string') {
    return value.length > MAX_STRING_LENGTH ? `${value.slice(0, MAX_STRING_LENGTH)}...` : value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitize(item, depth + 1));
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    const pairs = entries.map(([key, nested]) => [key, sanitize(nested, depth + 1)]);
    return Object.fromEntries(pairs) as Record<string, JSONValue>;
  }
  return String(value as string);
}

export default serializeValue;

/**
 * @file Structural equality comparison for nested JavaScript values.
 *
 * Handles the same type universe as deepClone: primitives, Date, RegExp,
 * Array, Set, Map, and plain objects.
 */

import isPlainObject from './is-plain-object.js';

/**
 * Recursively compares two values for structural equality.
 *
 * Handles: primitives, null, Date, RegExp, Array, Set, Map, plain objects.
 * Functions are compared by reference only — two distinct function literals
 * with identical bodies are not equal.
 * Class instances not in the above list (custom constructors) return false.
 *
 * @remarks
 * Circular references are handled via pair tracking: when the same (a, b)
 * pair is encountered again during recursion, the cycle is treated as
 * structurally isomorphic (returns true), letting non-circular properties
 * determine the overall result. Tracking overhead is O(depth) per comparison.
 *
 * Set comparison is O(n²) — acceptable since Set values in config objects
 * are small.
 *
 * @param a - First value
 * @param b - Second value
 * @returns true if structurally equal, false otherwise
 *
 * @example
 * deepEqual({ a: 1, b: [2, 3] }, { a: 1, b: [2, 3] }) // true
 * deepEqual(new Date('2024-01-01'), new Date('2024-01-01')) // true
 * deepEqual([1, 2], [1, 2, 3]) // false
 *
 * @example
 * // Circular references
 * const a: { self?: unknown } = { }; a.self = a;
 * const b: { self?: unknown } = { }; b.self = b;
 * deepEqual(a, b) // true
 */
/* eslint-disable functional/immutable-data, functional/prefer-readonly-type -- seenA/seenB are mutable tracking stacks scoped to one call tree, same pattern as deepClone's visited WeakSet */
function deepEqual(a: unknown, b: unknown, seenA: object[] = [], seenB: object[] = []): boolean {
  // Step 1: Reference/primitive equality — handles same ref, null===null,
  // equal primitives, and self-referential objects compared to themselves
  if (a === b) return true;

  // Step 2: One is null (both can't be — a===b above would have returned)
  if (a === null || b === null) return false;

  // Step 3: typeof mismatch (e.g. function vs object, string vs number)
  if (typeof a !== typeof b) return false;

  // Step 4: Non-object types that reached here are unequal — includes
  // primitives and functions (typeof 'function' !== 'object')
  if (typeof a !== 'object') return false;

  // From here: both are non-null objects with the same typeof

  if (a instanceof Date || b instanceof Date) return isDateEqual(a, b);
  if (a instanceof RegExp || b instanceof RegExp) return isRegExpEqual(a, b);

  // From here: only container types that recurse — cycle tracking required.
  const objectA = a;
  const objectB = b as object;
  if (hasSeenPair(objectA, objectB, seenA, seenB)) return true;
  seenA.push(objectA);
  seenB.push(objectB);

  const result = compareContainers(a, b, seenA, seenB);

  seenA.pop();
  seenB.pop();
  return result;
}

function hasSeenPair(objectA: object, objectB: object, seenA: object[], seenB: object[]): boolean {
  return seenA.some((seen, index) => seen === objectA && seenB[index] === objectB);
}

function isDateEqual(a: unknown, b: unknown): boolean {
  return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
}

function isRegExpEqual(a: unknown, b: unknown): boolean {
  return a instanceof RegExp && b instanceof RegExp && a.source === b.source && a.flags === b.flags;
}

function compareContainers(a: unknown, b: unknown, seenA: object[], seenB: object[]): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, index) => deepEqual(item, b[index], seenA, seenB))
    );
  }

  if (a instanceof Set || b instanceof Set) {
    return (
      a instanceof Set &&
      b instanceof Set &&
      a.size === b.size &&
      [...a].every((itemA) => [...b].some((itemB) => deepEqual(itemA, itemB, seenA, seenB)))
    );
  }

  if (a instanceof Map || b instanceof Map) {
    return (
      a instanceof Map &&
      b instanceof Map &&
      a.size === b.size &&
      [...a.entries()].every(
        ([key, value]) => b.has(key) && deepEqual(value, b.get(key), seenA, seenB),
      )
    );
  }

  if (isPlainObject(a) && isPlainObject(b)) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    return (
      keysA.length === keysB.length &&
      keysA.every(
        (key) =>
          Object.prototype.hasOwnProperty.call(b, key) && deepEqual(a[key], b[key], seenA, seenB),
      )
    );
  }

  return false;
}
/* eslint-enable functional/immutable-data, functional/prefer-readonly-type */

export default deepEqual;

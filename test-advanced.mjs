import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('skulpt');

const { default: trace } = await import('./dist/index.js');

// Test 1: Error handling
console.log('=== Test 1: Try/Except ===');
try {
  const steps = await trace(`
try:
    x = 1 / 0
except ZeroDivisionError:
    x = 0
`);
  console.log(`Steps: ${steps.length}`);
  for (const step of steps) {
    console.log(`  [${step.category}:${step.event}] ${JSON.stringify(step.detail)}`);
  }
} catch (e) {
  console.log(`ERROR: ${e.message}`);
}

// Test 2: Class definition
console.log('\n=== Test 2: Class ===');
try {
  const steps = await trace(`
class Dog:
    def __init__(self, name):
        self.name = name
    def bark(self):
        return "Woof!"

d = Dog("Rex")
sound = d.bark()
`);
  console.log(`Steps: ${steps.length}`);
  for (const step of steps.slice(0, 15)) {
    console.log(`  [${step.category}:${step.event}] ${JSON.stringify(step.detail)}`);
  }
} catch (e) {
  console.log(`ERROR: ${e.message}`);
}

// Test 3: List comprehension
console.log('\n=== Test 3: List Comprehension ===');
try {
  const steps = await trace(`
squares = [x * x for x in range(5)]
`);
  console.log(`Steps: ${steps.length}`);
  for (const step of steps.slice(0, 15)) {
    console.log(`  [${step.category}:${step.event}] ${JSON.stringify(step.detail)}`);
  }
} catch (e) {
  console.log(`ERROR: ${e.message}`);
}

// Test 4: Nested functions
console.log('\n=== Test 4: Nested Functions ===');
try {
  const steps = await trace(`
def outer():
    x = 10
    def inner():
        return x + 1
    return inner()

result = outer()
`);
  console.log(`Steps: ${steps.length}`);
  for (const step of steps.slice(0, 20)) {
    console.log(`  [${step.category}:${step.event}] ${JSON.stringify(step.detail)}`);
  }
} catch (e) {
  console.log(`ERROR: ${e.message}`);
}

// Test 5: While loop with break
console.log('\n=== Test 5: While Loop ===');
try {
  const steps = await trace(`
i = 0
while i < 10:
    if i == 5:
        break
    i = i + 1
`);
  console.log(`Steps: ${steps.length}`);
  for (const step of steps.slice(0, 20)) {
    console.log(`  [${step.category}:${step.event}] ${JSON.stringify(step.detail)}`);
  }
} catch (e) {
  console.log(`ERROR: ${e.message}`);
}

// Test 6: Syntax error
console.log('\n=== Test 6: Syntax Error ===');
try {
  const steps = await trace('def foo( return');
  console.log(`Steps: ${steps.length}`);
} catch (e) {
  console.log(`Caught: ${e.constructor.name}: ${e.message}`);
}

// Test 7: With custom options (bindings only)
console.log('\n=== Test 7: Bindings Only ===');
try {
  const steps = await trace('a = 1\nb = 2\nc = a + b', {
    options: {
      bindings: {
        kind: { assignment: true, augmented: false, annotation: false, unpacking: false, global: false, nonlocal: false, walrus: false },
        events: { create: true, assign: true, read: true, delete: false },
        filter: [],
      },
    },
  });
  console.log(`Steps: ${steps.length}`);
  for (const step of steps) {
    console.log(`  [${step.category}:${step.event}] ${JSON.stringify(step.detail)}`);
  }
} catch (e) {
  console.log(`ERROR: ${e.message}`);
}

// Test 8: Empty code
console.log('\n=== Test 8: Empty Code ===');
try {
  const steps = await trace('');
  console.log(`Steps: ${steps.length}`);
} catch (e) {
  console.log(`Caught: ${e.constructor.name}: ${e.message}`);
}

console.log('\n=== ALL TESTS COMPLETE ===');

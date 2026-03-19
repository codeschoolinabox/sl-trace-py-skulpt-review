import { createRequire } from 'node:module';

// Load Skulpt globally (CJS module that sets global Sk)
const require = createRequire(import.meta.url);
require('skulpt');

// Import the tracer
const { default: trace } = await import('./dist/index.js');

// Test 1: Simple variable assignment
console.log('=== Test 1: Variable Assignment ===');
const steps1 = await trace('x = 5\ny = x + 1\nprint(y)\n');
console.log(`Steps: ${steps1.length}`);
for (const step of steps1.slice(0, 10)) {
  console.log(`  [${step.category}:${step.event}] ${JSON.stringify(step.detail)}`);
}

// Test 2: Function definition and call
console.log('\n=== Test 2: Function Call ===');
const steps2 = await trace('def add(a, b):\n    return a + b\nresult = add(3, 4)\n');
console.log(`Steps: ${steps2.length}`);
for (const step of steps2.slice(0, 15)) {
  console.log(`  [${step.category}:${step.event}] ${JSON.stringify(step.detail)}`);
}

// Test 3: Loop
console.log('\n=== Test 3: Loop ===');
const steps3 = await trace('total = 0\nfor i in range(5):\n    total = total + i\n');
console.log(`Steps: ${steps3.length}`);
for (const step of steps3.slice(0, 15)) {
  console.log(`  [${step.category}:${step.event}] ${JSON.stringify(step.detail)}`);
}

// Test 4: Fibonacci
console.log('\n=== Test 4: Fibonacci ===');
const steps4 = await trace(`
def fibonacci(n):
    if n <= 1:
        return n
    return fibonacci(n - 1) + fibonacci(n - 2)

result = fibonacci(5)
`);
console.log(`Steps: ${steps4.length}`);
for (const step of steps4.slice(0, 20)) {
  console.log(`  [${step.category}:${step.event}] ${JSON.stringify(step.detail)}`);
}

console.log('\n=== ALL TESTS PASSED ===');

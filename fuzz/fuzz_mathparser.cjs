// Jazzer.js target for app/utils/mathParser.js (see fuzz/README.md).
//
// parseMathExpression turns text the user types into a JavaScript function
// string that the page compiles, so its output is checked as code:
// - the only exception is the documented "MathLex parsing error";
// - jsFunctionString compiles (vm.Script: parsed, never run, so Jazzer.js's
//   remote-code-execution detector keeps watching eval and Function for any
//   call from the parser itself);
// - its parameters are exactly `variables`, each a plain identifier;
// - outside comments, it names nothing but those parameters, `Math` and its
//   own properties, `Infinity`, `Set` and the keywords the translation uses,
//   so no input can reach another global (a code-injection check).
'use strict';

const vm = require('node:vm');

// Placeholders are reported with console.warn; at fuzzing speed that is noise.
console.warn = () => {};

// Load MathLex as a global the same way the Jest suite does.
require('../test/setup/mathlex.cjs');
// mathParser.js is an ES module in a package without "type"; Jazzer.js
// instruments it on require (the same transform Jest applies through Babel).
const { parseMathExpression } = require('../app/utils/mathParser.js');

const KEYWORDS = new Set(['function', 'return', 'new', 'true', 'false']);
const GLOBALS = new Set(['Math', 'Infinity', 'Set']);
const MATH_MEMBERS = new Set(Object.getOwnPropertyNames(Math));
const HEADER = /^function\(([^)]*)\) \{ return ([\s\S]*); \}$/;
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

function fail(message, source, result) {
  throw new Error(
    `${message}\ninput: ${JSON.stringify(source)}\noutput: ${result.jsFunctionString}`,
  );
}

function check(source, result) {
  const code = result.jsFunctionString;
  const header = HEADER.exec(code);
  if (header === null) fail('not a function string', source, result);
  const params = header[1] === '' ? [] : header[1].split(', ');
  if (params.join() !== result.variables.join()) {
    fail('parameters differ from variables', source, result);
  }
  for (const name of params) {
    if (!IDENTIFIER.test(name) || KEYWORDS.has(name) || GLOBALS.has(name)) {
      fail(`bad parameter name ${name}`, source, result);
    }
  }
  try {
    new vm.Script(`(${code});`);
  } catch (err) {
    fail(`does not compile: ${err.message}`, source, result);
  }
  // Comments carry the placeholders; the code is what remains.
  const bare = header[2].replace(/\/\*[\s\S]*?\*\//g, ' ');
  if (bare.includes('/*') || bare.includes('*/')) {
    fail('unbalanced comment', source, result);
  }
  const allowed = new Set([...params, ...KEYWORDS, ...GLOBALS]);
  for (const match of bare.matchAll(/(?<![\w$.])[A-Za-z_$][\w$]*/g)) {
    if (!allowed.has(match[0])) {
      fail(`refers to ${match[0]}`, source, result);
    }
  }
  for (const match of bare.matchAll(/([\w$]*)\s*\.\s*([A-Za-z_$][\w$]*)/g)) {
    if (match[1] !== 'Math' || !MATH_MEMBERS.has(match[2])) {
      fail(`property access ${match[0]}`, source, result);
    }
  }
}

/** @param {Buffer} data */
function fuzz(data) {
  const source = data.toString('utf8');
  let result;
  try {
    result = parseMathExpression(source);
  } catch (err) {
    if (
      err instanceof Error &&
      err.message.startsWith('MathLex parsing error:')
    ) {
      return;
    }
    throw err;
  }
  check(source, result);
}

module.exports = { fuzz };

// Jazzer.js target for app/utils/mathParser.js (see fuzz/README.md).
//
// parseMathExpression turns text the user types into a JavaScript function
// string that the page compiles, so its output is checked as code:
// - the only exception is the documented "MathLex parsing error";
// - jsFunctionString parses as one anonymous function expression (with
//   @babel/parser: the code is read as a syntax tree and never compiled or
//   run, so Jazzer.js's remote-code-execution detector keeps watching eval
//   and Function for any call from the parser itself);
// - its parameters are exactly `variables`, each a plain identifier, and its
//   body is a single return statement (with no argument when the whole
//   expression is one placeholder comment);
// - every node of the returned expression is one of the kinds the
//   translation writes, with only the operators it writes; it names nothing
//   but those parameters, `Math` and its own properties, `Infinity` and `Set`,
//   so no input can reach another global (a code-injection check).
'use strict';

const { parse } = require('@babel/parser');

// Placeholders are reported with console.warn; at fuzzing speed that is noise.
console.warn = () => {};

// Load MathLex as a global the same way the Jest suite does.
require('../test/setup/mathlex.cjs');
// mathParser.js is an ES module in a package without "type"; Jazzer.js
// instruments it on require (the same transform Jest applies through Babel).
const { parseMathExpression } = require('../app/utils/mathParser.js');

const RESERVED = new Set(['function', 'return', 'new', 'true', 'false']);
const GLOBALS = new Set(['Math', 'Infinity', 'Set']);
const MATH_MEMBERS = new Set(Object.getOwnPropertyNames(Math));
const HEADER = /^function\(([^)]*)\) \{ return ([\s\S]*); \}$/;
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

// The node kinds the translation writes, each with the operators it uses.
const OPERATORS = {
  BinaryExpression: new Set([
    '+',
    '-',
    '*',
    '/',
    '%',
    '===',
    '!==',
    '<',
    '<=',
    '>',
    '>=',
  ]),
  LogicalExpression: new Set(['&&', '||']),
  UnaryExpression: new Set(['-', '+', '!']),
};
const LEAVES = new Set(['NumericLiteral', 'BooleanLiteral']);
const SYNTAX_KEYS = new Set([
  'type',
  'start',
  'end',
  'loc',
  'range',
  'extra',
  'leadingComments',
  'trailingComments',
  'innerComments',
]);

function fail(message, source, result) {
  throw new Error(
    `${message}\ninput: ${JSON.stringify(source)}\noutput: ${result.jsFunctionString}`,
  );
}

/** The child nodes of `node`, in source order. */
function children(node) {
  const out = [];
  for (const [key, value] of Object.entries(node)) {
    if (SYNTAX_KEYS.has(key) || value === null || typeof value !== 'object') {
      continue;
    }
    for (const child of Array.isArray(value) ? value : [value]) {
      if (child !== null && typeof child.type === 'string') out.push(child);
    }
  }
  return out;
}

/**
 * Checks one node of the returned expression and queues its children.
 * Returns a message when the node is not something the translation writes.
 */
function checkNode(node, names, queue) {
  switch (node.type) {
    case 'Identifier':
      return names.has(node.name) ? null : `refers to ${node.name}`;
    case 'MemberExpression':
      // Only Math.<own property>; the property name is not a reference.
      if (
        node.computed ||
        node.object.type !== 'Identifier' ||
        node.object.name !== 'Math' ||
        node.property.type !== 'Identifier' ||
        !MATH_MEMBERS.has(node.property.name)
      ) {
        return 'property access other than Math.<member>';
      }
      return null;
    case 'NewExpression':
      if (node.callee.type !== 'Identifier' || node.callee.name !== 'Set') {
        return 'new of something other than Set';
      }
      queue.push(...node.arguments);
      return null;
    case 'CallExpression':
    case 'ArrayExpression':
      queue.push(...children(node));
      return null;
    default:
      if (Object.hasOwn(OPERATORS, node.type)) {
        if (!OPERATORS[node.type].has(node.operator)) {
          return `${node.type} with operator ${node.operator}`;
        }
        queue.push(...children(node));
        return null;
      }
      return LEAVES.has(node.type) ? null : `unexpected ${node.type}`;
  }
}

/** The header's parameters, checked against `variables`. */
function checkParams(source, result) {
  const header = HEADER.exec(result.jsFunctionString);
  if (header === null) fail('not a function string', source, result);
  const params = header[1] === '' ? [] : header[1].split(', ');
  if (params.join() !== result.variables.join()) {
    fail('parameters differ from variables', source, result);
  }
  for (const name of params) {
    if (!IDENTIFIER.test(name) || RESERVED.has(name) || GLOBALS.has(name)) {
      fail(`bad parameter name ${name}`, source, result);
    }
  }
  return params;
}

/** The function string's syntax tree: one plain anonymous function. */
function parseFunction(source, result) {
  let program;
  try {
    program = parse(`(${result.jsFunctionString});`, {
      sourceType: 'script',
    }).program;
  } catch (err) {
    fail(`does not parse: ${err.message}`, source, result);
  }
  const statement = program.body.length === 1 ? program.body[0] : null;
  const fn =
    statement?.type === 'ExpressionStatement' ? statement.expression : null;
  if (
    fn?.type !== 'FunctionExpression' ||
    fn.id !== null ||
    fn.async ||
    fn.generator ||
    program.directives.length !== 0 ||
    fn.body.directives.length !== 0
  ) {
    fail('not one plain function expression', source, result);
  }
  return fn;
}

function check(source, result) {
  const params = checkParams(source, result);
  const fn = parseFunction(source, result);
  const parsedParams = fn.params.map((p) =>
    p.type === 'Identifier' ? p.name : null,
  );
  if (parsedParams.join() !== params.join() || parsedParams.includes(null)) {
    fail('parsed parameters differ from variables', source, result);
  }
  const [ret, ...rest] = fn.body.body;
  if (ret?.type !== 'ReturnStatement' || rest.length) {
    fail('body is not a single return', source, result);
  }

  // A body that is one placeholder is a comment: `return /* ... */;` has no
  // argument, and there is nothing more to check.
  const names = new Set([...params, ...GLOBALS]);
  const queue = ret.argument === null ? [] : [ret.argument];
  while (queue.length > 0) {
    const message = checkNode(queue.pop(), names, queue);
    if (message !== null) fail(message, source, result);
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

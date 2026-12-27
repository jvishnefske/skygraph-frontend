/**
 * @file mathParser.js
 * @description This module provides functionality to parse mathematical expressions
 *              using MathLex and convert them into executable JavaScript function strings.
 *              It replaces the core logic previously found in app/scripts/parser.js.
 */

// List of JavaScript reserved words and forbidden global names to prevent variable name clashes.
// These are used to validate variable names extracted from the math expression.
const reservedWords = [
  'abstract',
  'arguments',
  'boolean',
  'break',
  'byte',
  'case',
  'catch',
  'char',
  'class',
  'const',
  'continue',
  'debugger',
  'default',
  'delete',
  'do',
  'double',
  'else',
  'enum',
  'eval',
  'export',
  'extends',
  'false',
  'final',
  'finally',
  'float',
  'for',
  'function',
  'goto',
  'if',
  'implements',
  'import',
  'in',
  'instanceof',
  'int',
  'interface',
  'let',
  'long',
  'native',
  'new',
  'null',
  'package',
  'private',
  'protected',
  'public',
  'return',
  'short',
  'static',
  'super',
  'switch',
  'synchronized',
  'this',
  'throw',
  'throws',
  'transient',
  'true',
  'try',
  'typeof',
  'var',
  'void',
  'volatile',
  'while',
  'with',
  'yield',
];
const forbiddenWords = [
  'Array',
  'Date',
  'eval',
  'function',
  'hasOwnProperty',
  'Infinity',
  'isFinite',
  'isNaN',
  'isPrototypeOf',
  'length',
  'Math',
  'NaN',
  'name',
  'Number',
  'Object',
  'prototype',
  // The translation builds sets with `new Set(...)`; a parameter named Set
  // would shadow the constructor.
  'Set',
  'String',
  'toString',
  'undefined',
  'valueOf',
];
const allForbiddenWords = reservedWords.concat(forbiddenWords);

/**
 * Checks if an object contains a specific key of its own.
 *
 * Inherited properties do not count: the keys looked up here are names typed
 * by the user, and `obj['toString']` or `obj['constructor']` would otherwise
 * find a function on Object.prototype and be mistaken for a table entry.
 *
 * @param {object} obj - The object to check.
 * @param {string} key - The key to look for.
 * @returns {boolean} True if the key exists in the object, false otherwise.
 */
function contains(obj, key) {
  return Object.hasOwn(obj, key);
}

/**
 * Orders two strings by their UTF-16 code units, the order a bare `sort()`
 * uses (so `X` comes before `a`), but stated explicitly and independent of
 * the locale.
 *
 * @param {string} a - The first string.
 * @param {string} b - The second string.
 * @returns {number} Negative, zero or positive, as `Array.prototype.sort` expects.
 */
function compareCodeUnits(a, b) {
  return Number(a > b) - Number(a < b);
}

// A temporary array to collect variable names encountered during tree traversal.
// It is reset for each call to parseMathExpression.
let collectedFunctionVars = [];

// Set when the translation leaves a placeholder comment. It is reset for each
// call to parseMathExpression.
let leftPlaceholder = false;

/**
 * Writes `text` as a comment standing in for notation that has no JavaScript
 * translation. A placeholder may hold others (`/* union(/* factorial(a) * /,
 * b) * /`), so every star-slash that would end the comment early is broken
 * up: text inside a placeholder can never escape it and run as code.
 *
 * @param {string} text - What the placeholder says.
 * @param {boolean} [spaced=true] - Whether to pad the text with spaces.
 * @returns {string} The comment.
 */
function placeholder(text, spaced = true) {
  leftPlaceholder = true;
  const pad = spaced ? ' ' : '';
  return `/*${pad}${text.replaceAll('*/', '* /')}${pad}*/`;
}

/**
 * Whether `code` is exactly one comment (as {@link placeholder} writes them).
 *
 * @param {string} code - A translated expression.
 * @returns {boolean} True if nothing but the comment is there.
 */
function isPlaceholder(code) {
  return code.startsWith('/*') && code.indexOf('*/') === code.length - 2;
}

/**
 * Applies a unary `+` or `-` to a translated operand. An operand that starts
 * with a sign is parenthesised: `-` then `-x` must not run together into the
 * decrement `--x` (which changes x, or does not compile at all).
 *
 * @param {string} sign - '+' or '-'.
 * @param {string} operand - The translated operand.
 * @returns {string} The signed expression.
 */
function prefix(sign, operand) {
  return /^[+-]/.test(operand) ? `${sign}(${operand})` : `${sign}${operand}`;
}

/**
 * Recursively converts a MathLex parse tree node into a JavaScript expression string.
 * This function handles basic arithmetic operations, literals, variables, parentheses,
 * and a limited set of mathematical functions.
 *
 * @param {Array} tree - A node from the MathLex parse tree (e.g., `['Plus', operand1, operand2]`).
 * @returns {string} The JavaScript equivalent of the parse tree node.
 */
function treeToJS(tree) {
  // Special variables that map to JavaScript's Math constants.
  const specialVars = {
    e: 'Math.E',
    pi: 'Math.PI',
    infinity: 'Infinity',
    oo: 'Infinity', // 'oo' is also used for infinity in MathLex
    true: 'true',
    false: 'false',
  };

  const token = tree[0]; // The type of the current node (e.g., 'Plus', 'Variable', 'Function').

  switch (token) {
    case 'Empty':
      return '0'; // Represents an empty expression, default to 0 or an empty string
    case 'EmptySet':
      return 'new Set()'; // Represents an empty set

    // Arithmetic Operations
    case 'Plus':
      return `${treeToJS(tree[1])} + ${treeToJS(tree[2])}`;
    case 'Minus':
      return `${treeToJS(tree[1])} - ${treeToJS(tree[2])}`;
    case 'Times':
      return `${treeToJS(tree[1])} * ${treeToJS(tree[2])}`;
    case 'Divide':
      // tree[3] indicates if it's a fraction (true) or inline division (false)
      return `(${treeToJS(tree[1])}) / (${treeToJS(tree[2])})`;
    case 'Modulus':
      return `(${treeToJS(tree[1])}) % (${treeToJS(tree[2])})`;
    case 'Exponent':
      return `Math.pow(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`;
    case 'Positive':
      return prefix('+', treeToJS(tree[1]));
    case 'Negative':
      return prefix('-', treeToJS(tree[1]));
    case 'PlusMinus':
      // Represents a value that can be either sum or difference.
      // This is ambiguous for a single JS expression. Returning the sum for now.
      // A more robust solution would return an array or a custom object.
      return `(${treeToJS(tree[1])} + ${treeToJS(tree[2])})`;
    case 'MinusPlus':
      // Similar to PlusMinus, returning the difference.
      return `(${treeToJS(tree[1])} - ${treeToJS(tree[2])})`;
    case 'Ratio':
      return `(${treeToJS(tree[1])}) / (${treeToJS(tree[2])})`; // Treat ratio as division

    // Literals, Variables, Constants
    case 'Literal':
      return String(tree[2]);
    case 'Variable': {
      const varName = tree[1];
      if (contains(specialVars, varName)) {
        return specialVars[varName];
      } else if (!allForbiddenWords.includes(varName)) {
        if (!collectedFunctionVars.includes(varName)) {
          collectedFunctionVars.push(varName);
        }
        return varName;
      } else {
        console.warn(`Forbidden variable name encountered: ${varName}`);
        return placeholder(`forbidden_var:${varName}`, false);
      }
    }
    case 'Constant': {
      const constName = tree[1].toLowerCase();
      if (contains(specialVars, constName)) {
        return specialVars[constName];
      } else {
        // For other mathematical constants like 'gamma', 'tau', or set notations like 'C', 'R', 'Z', etc.
        // These don't have direct JS equivalents and might need custom objects or be treated as variables.
        console.warn(`Unsupported constant: ${tree[1]}`);
        return placeholder(`unsupported_constant:${tree[1]}`, false);
      }
    }

    // Grouping
    case 'Parentheses':
      return `(${treeToJS(tree[1])})`;
    case 'AbsVal':
      return `Math.abs(${treeToJS(tree[1])})`;
    case 'Norm':
      return placeholder(`norm(${treeToJS(tree[1])})`); // Requires vector/matrix library

    // Logical Operations
    case 'Equal':
      return `(${treeToJS(tree[1])} === ${treeToJS(tree[2])})`;
    case 'NotEqual':
      return `(${treeToJS(tree[1])} !== ${treeToJS(tree[2])})`;
    case 'Less':
      return `(${treeToJS(tree[1])} < ${treeToJS(tree[2])})`;
    case 'LessEqual':
      return `(${treeToJS(tree[1])} <= ${treeToJS(tree[2])})`;
    case 'Greater':
      return `(${treeToJS(tree[1])} > ${treeToJS(tree[2])})`;
    case 'GreaterEqual':
      return `(${treeToJS(tree[1])} >= ${treeToJS(tree[2])})`;
    case 'And':
      return `(${treeToJS(tree[1])} && ${treeToJS(tree[2])})`;
    case 'Or':
      return `(${treeToJS(tree[1])} || ${treeToJS(tree[2])})`;
    case 'Not':
      return `!(${treeToJS(tree[1])})`;
    // Iff and Xor compare truth values, so each operand is translated (and
    // written) once: spelling them as `(a && b) || (!a && !b)` doubled both
    // operands at every level, and nested `<->` grew exponentially in time
    // and in the length of the generated code.
    case 'Iff': // If and only if (logical equivalence)
      return `(!(${treeToJS(tree[1])}) === !(${treeToJS(tree[2])}))`;
    case 'Implies': // Implication (A -> B is !A || B)
      // tree[3] indicates direction, but for JS, A -> B is always !A || B
      return `(!(${treeToJS(tree[1])}) || (${treeToJS(tree[2])}))`;
    case 'Xor': // Exclusive OR
      return `(!(${treeToJS(tree[1])}) !== !(${treeToJS(tree[2])}))`;
    case 'Equivalent':
      return `(${treeToJS(tree[1])} === ${treeToJS(tree[2])})`;
    case 'NotEquivalent':
      return `(${treeToJS(tree[1])} !== ${treeToJS(tree[2])})`;

    // Relational (non-equality)
    case 'RatioEqual':
      return placeholder(
        `ratio_equal(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`,
      );
    case 'Congruent':
      return placeholder(
        `congruent(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`,
      );
    case 'Similar':
      return placeholder(`similar(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`);
    case 'Parallel':
      return placeholder(
        `parallel(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`,
      );
    case 'Perpendicular':
      return placeholder(
        `perpendicular(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`,
      );
    case 'Divides':
      return `((${treeToJS(tree[2])}) % (${treeToJS(tree[1])}) === 0)`;
    case 'NotDivides':
      return `((${treeToJS(tree[2])}) % (${treeToJS(tree[1])}) !== 0)`;

    // Set Operations
    case 'Union':
      return placeholder(`union(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`);
    case 'Intersection':
      return placeholder(
        `intersection(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`,
      );
    case 'SetDiff':
      return placeholder(
        `setDifference(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`,
      );
    case 'Subset':
      return placeholder(
        `isSubset(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`,
      );
    case 'Superset':
      return placeholder(
        `isSuperset(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`,
      );
    case 'ProperSubset':
      return placeholder(
        `isProperSubset(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`,
      );
    case 'ProperSuperset':
      return placeholder(
        `isProperSuperset(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`,
      );
    case 'Inclusion': // Element in set
      return placeholder(`${treeToJS(tree[2])}.has(${treeToJS(tree[1])})`);
    case 'Set': {
      const setElements = tree[1].map((item) => treeToJS(item)).join(', ');
      return `new Set([${setElements}])`;
    }
    // Represent as a JS array
    case 'List': {
      const listElements = tree[1].map((item) => treeToJS(item)).join(', ');
      return `[${listElements}]`;
    }
    case 'SetBuilder': {
      // { x : P(x) }. MathLex gives the conditions as a list of nodes. This is
      // complex and requires a filter/map operation over a domain.
      const conditions = tree[2].map(treeToJS).join(', ');
      return placeholder(`setBuilder(${treeToJS(tree[1])}, ${conditions})`);
    }
    case 'Range':
      // tree[1] is start inclusive, tree[4] is end inclusive
      // tree[2] is start value, tree[3] is end value
      // This is a conceptual range, not a direct JS array.
      return placeholder(
        `range(${treeToJS(tree[2])}, ${treeToJS(tree[3])}, ${tree[1] ? 'inclusive_start' : 'exclusive_start'}, ${tree[4] ? 'inclusive_end' : 'exclusive_end'})`,
      );

    // Vector/Matrix Operations
    case 'Vector': {
      const vectorElements = tree[1].map((item) => treeToJS(item)).join(', ');
      return `[${vectorElements}]`; // Simple array for now, could be a custom Vector class
    }
    case 'DotProduct':
      return placeholder(
        `dotProduct(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`,
      );
    case 'CrossProduct':
      return placeholder(
        `crossProduct(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`,
      );
    case 'WedgeProduct':
      return placeholder(
        `wedgeProduct(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`,
      );
    case 'TensorProduct':
      return placeholder(
        `tensorProduct(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`,
      );
    case 'Vectorizer':
      return placeholder(`vectorizer(${treeToJS(tree[1])})`);
    case 'UnitVectorizer':
      return placeholder(`unitVectorizer(${treeToJS(tree[1])})`);

    // Calculus and Special Functions/Operators
    case 'Factorial':
      return placeholder(`factorial(${treeToJS(tree[1])})`); // Requires a factorial function
    case 'Prime':
      return placeholder(`prime(${treeToJS(tree[1])})`); // Placeholder for derivative notation (f')
    case 'DotDiff': {
      // This represents derivatives with respect to time (e.g., x_dot, x_double_dot)
      // The MathLex parser handles multiple dots by nesting 'DotDiff' nodes.
      let dotCount = 0;
      let current = tree;
      while (current[0] === 'DotDiff') {
        dotCount++;
        current = current[1];
      }
      return placeholder(`${dotCount}-dot_derivative(${treeToJS(current)})`);
    }
    case 'Partial':
      return placeholder(`partial(${treeToJS(tree[1])})`);
    case 'Differential':
      return placeholder(`differential(${treeToJS(tree[1])})`);
    case 'Change':
      return placeholder(`change(${treeToJS(tree[1])})`);
    case 'Gradient':
      return placeholder(`gradient(${treeToJS(tree[1])})`);
    case 'Divergence':
      return placeholder(`divergence(${treeToJS(tree[1])})`);
    case 'Curl':
      return placeholder(`curl(${treeToJS(tree[1])})`);
    case 'Superscript': {
      // This is often used for exponents, but can also be for other notations.
      // If it's a number, it's likely an exponent. Otherwise, it's a notation.
      // For now, treat as Math.pow if the superscript is a number, otherwise a placeholder.
      const base = treeToJS(tree[1]);
      const superscript = treeToJS(tree[2]);
      if (!isNaN(parseFloat(superscript)) && isFinite(superscript)) {
        return `Math.pow(${base}, ${superscript})`;
      }
      return placeholder(`superscript(${base}, ${superscript})`);
    }
    case 'Subscript': {
      // Subscripts usually denote elements of a sequence/array or specific variables.
      // This is highly context-dependent. Treat as array access if base is an array/list,
      // otherwise as a composite variable name.
      const subBase = treeToJS(tree[1]);
      const subIndex = treeToJS(tree[2]);
      return placeholder(`subscript(${subBase}, ${subIndex})`); // e.g., `${subBase}[${subIndex}]` if `subBase` is an array
    }

    // Quantifiers
    case 'Forall':
      return placeholder(`forall(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`);
    case 'Exists':
      return placeholder(`exists(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`);
    case 'Unique':
      return placeholder(`unique(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`);

    // Function Calls (general and specific MathLex functions)
    case 'Function': {
      const funcNameNode = tree[1];
      const args = tree[2];

      if (funcNameNode[0] !== 'Variable') {
        console.warn(
          'Expected function name to be a variable, but got:',
          funcNameNode,
        );
        return placeholder(`invalid_function_name`);
      }
      const funcName = funcNameNode[1];
      const jsArgs = args.map((argTree) => treeToJS(argTree));

      switch (funcName) {
        // Standard Math functions
        case 'sin':
        case 'cos':
        case 'tan':
        case 'asin':
        case 'acos':
        case 'atan':
        case 'sinh':
        case 'cosh':
        case 'tanh':
        case 'log': // Math.log is natural log (ln)
        case 'exp': // Math.exp is e^x
        case 'sqrt':
        case 'abs':
        case 'floor':
        case 'ceil':
          return `Math.${funcName}(${jsArgs.join(',')})`;
        case 'ln': // Natural logarithm
          return `Math.log(${jsArgs[0]})`;
        case 'log10': // Base 10 logarithm
          return `Math.log10(${jsArgs[0]})`;
        case 'log2': // Base 2 logarithm
          return `Math.log2(${jsArgs[0]})`;
        case 'csc':
        case 'sec':
        case 'cot':
        case 'acsc':
        case 'asec':
        case 'acot':
        case 'csch':
        case 'sech':
        case 'coth':
        case 'acsch':
        case 'asech':
        case 'acoth':
          // These are not directly in Math, need to implement via sin/cos/tan
          return placeholder(`${funcName}(${jsArgs.join(',')})`);
        case 'root': // root(x, n) -> Math.pow(x, 1/n)
          if (jsArgs.length === 2) {
            return `Math.pow(${jsArgs[0]}, 1/${jsArgs[1]})`;
          }
          console.warn(`Invalid arguments for root function: ${jsArgs.length}`);
          return placeholder(`root(${jsArgs.join(',')})`);

        // Aggregation functions (sum, prod, big union, big intersect)
        case 'sum':
        case 'prod':
        case 'Union':
        case 'Intersect':
          // These require iterating over a range, which is complex in simple JS.
          // The arguments structure for these is complex (e.g., [expression, variable, lower_bound, upper_bound])
          return placeholder(`${funcName}(${jsArgs.join(',')})`);
        case 'lim':
        case 'limit':
          // Arguments: [expression, variable, limit_point]
          return placeholder(`limit(${jsArgs.join(',')})`);

        // Calculus operators (often require symbolic libraries or specific numerical methods)
        case 'int':
        case 'integral':
          // Arguments: [integrand, variable, lower_bound, upper_bound]
          return placeholder(`integral(${jsArgs.join(',')})`);
        case 'diff': // Differential, arguments: [expression, variable]
          return placeholder(`diff(${jsArgs.join(',')})`);
        case 'pdiff': // Partial differential, arguments: [expression, variable]
          return placeholder(`pdiff(${jsArgs.join(',')})`);
        case 'grad':
        case 'div':
        case 'curl':
          return placeholder(`${funcName}(${jsArgs.join(',')})`);

        // Combinatorics
        case 'combination': // C(n, k)
        case 'comb':
          return placeholder(`combination(${jsArgs.join(',')})`);
        case 'perm': // P(n, k)
          return placeholder(`permutation(${jsArgs.join(',')})`);
        case 'choose': // Alias for combination
          return placeholder(`choose(${jsArgs.join(',')})`);

        // Special functions
        case 'Gamma':
          return placeholder(`Gamma(${jsArgs.join(',')})`); // Requires a Gamma function implementation

        default:
          // Nothing defines other functions here: a direct call would reach
          // whatever global has the name the user typed (`fetch(x)`,
          // `alert(x)`), so it stays a placeholder like the rest.
          console.warn(`Unknown function: ${funcName}`);
          return placeholder(`${funcName}(${jsArgs.join(',')})`);
      }
    }

    // Quantum Mechanics Notation
    case 'Bra':
      return placeholder(`bra(${treeToJS(tree[1])})`);
    case 'Ket':
      return placeholder(`ket(${treeToJS(tree[1])})`);
    case 'BraKet':
      return placeholder(`braKet(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`);

    // Other complex structures
    case 'Integral': {
      // This is the specific integral node from the grammar, distinct from 'int' function.
      // Structure: ['Integral', integrand, differential_variable, bounds_object]
      // bounds_object: {lo: lower_bound_tree, hi: upper_bound_tree}
      const integrand = treeToJS(tree[1]);
      const diffVar = treeToJS(tree[2]);
      const bounds = tree[3];
      const lowerBound = bounds.lo ? treeToJS(bounds.lo) : 'null';
      const upperBound = bounds.hi ? treeToJS(bounds.hi) : 'null';
      return placeholder(
        `integral(${integrand}, ${diffVar}, ${lowerBound}, ${upperBound})`,
      );
    }

    case 'BigUnion':
      return placeholder(
        `bigUnion(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`,
      );
    case 'BigIntersect':
      return placeholder(
        `bigIntersect(${treeToJS(tree[1])}, ${treeToJS(tree[2])})`,
      );

    default:
      // For any other unsupported token, return an error placeholder.
      console.warn(`Unhandled MathLex node type: ${token}`, tree);
      return placeholder(`unsupported_token:${token}`);
  }
}

/**
 * Parses a mathematical expression string using MathLex and converts it into a
 * JavaScript function string. It also identifies and returns the variables
 * present in the expression.
 *
 * @param {string} mathExpression - The mathematical expression string to parse.
 * @returns {{jsFunctionString: string, variables: string[], parseTree: Array}}
 *          An object containing:
 *          - `jsFunctionString`: The generated JavaScript function string (e.g., "function(x, y) { return Math.pow(x, y); }").
 *          - `variables`: An array of variable names found in the expression (e.g., ['x', 'y']).
 *          - `parseTree`: The raw parse tree generated by MathLex (useful for debugging).
 * @throws {Error} If MathLex encounters a parsing error.
 */
export function parseMathExpression(mathExpression) {
  collectedFunctionVars = []; // Reset collected variables for each new parse call.
  let tree;

  try {
    // MathLex is assumed to be globally available (e.g., loaded via a script tag).
    // If MathLex were an ES6 module, it would be imported here.
    tree = MathLex.parse(mathExpression);
  } catch (err) {
    throw new Error(`MathLex parsing error: ${err.message}`, { cause: err });
  }

  // Convert the MathLex parse tree into a JavaScript expression body.
  leftPlaceholder = false;
  let jsBody = treeToJS(tree);
  // A placeholder inside an expression (`x + /* factorial(y) */`) would leave
  // an operator without an operand; the whole expression has no translation
  // then, and becomes one placeholder, so the function string still compiles.
  if (leftPlaceholder && !isPlaceholder(jsBody)) {
    jsBody = placeholder(jsBody);
  }

  // Sort the collected variables by UTF-16 code units (what a bare sort() does)
  // for a consistent function signature.
  const sortedVars = collectedFunctionVars.toSorted(compareCodeUnits);

  // Construct the full JavaScript function string.
  const jsFunctionString = `function(${sortedVars.join(', ')}) { return ${jsBody}; }`;

  return {
    jsFunctionString: jsFunctionString,
    variables: sortedVars,
    parseTree: tree, // Include the parse tree for potential debugging or further processing.
  };
}

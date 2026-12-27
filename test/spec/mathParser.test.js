import { parseMathExpression } from '../../app/utils/mathParser.js';

// These tests go through the real MathLex parser (see test/setup/mathlex.cjs),
// so they pin down what the module does with the trees MathLex actually
// produces, not with trees we imagine it produces.

/** The JavaScript expression generated for `expression`. */
function body(expression) {
  const { jsFunctionString } = parseMathExpression(expression);
  const match = /^function\(.*?\) \{ return (.*); \}$/s.exec(jsFunctionString);
  if (match === null) {
    throw new Error(`unexpected function string: ${jsFunctionString}`);
  }
  return match[1];
}

/** Turns the generated function string into a callable function. */
function compile(expression) {
  const { jsFunctionString } = parseMathExpression(expression);
  return new Function(`return ${jsFunctionString};`)();
}

let warn;

beforeEach(() => {
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  warn.mockRestore();
});

describe('parseMathExpression result', () => {
  it('returns the function string, its variables and the parse tree', () => {
    expect(parseMathExpression('x+1')).toEqual({
      jsFunctionString: 'function(x) { return x + 1; }',
      variables: ['x'],
      parseTree: ['Plus', ['Variable', 'x'], ['Literal', 'Int', 1]],
    });
    expect(warn).not.toHaveBeenCalled();
  });

  it('lists each variable once, in alphabetical order', () => {
    const result = parseMathExpression('y*x+x');

    expect(result.variables).toEqual(['x', 'y']);
    expect(result.jsFunctionString).toBe(
      'function(x, y) { return y * x + x; }',
    );
  });

  it('orders variables by code unit, capitals first, whatever the locale', () => {
    const result = parseMathExpression('b*X+a');

    expect(result.variables).toEqual(['X', 'a', 'b']);
    expect(result.jsFunctionString).toBe(
      'function(X, a, b) { return b * X + a; }',
    );
  });

  it('does not carry variables over from a previous call', () => {
    parseMathExpression('a+b');

    expect(parseMathExpression('x').variables).toEqual(['x']);
  });

  it('produces a function without parameters for a constant expression', () => {
    const result = parseMathExpression('1+2');

    expect(result.variables).toEqual([]);
    expect(result.jsFunctionString).toBe('function() { return 1 + 2; }');
    expect(compile('1+2')()).toBe(3);
  });

  it('wraps a MathLex syntax error and keeps the original as the cause', () => {
    let error;
    try {
      parseMathExpression('x +');
    } catch (err) {
      error = err;
    }

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toMatch(
      /^MathLex parsing error: Parse error .*Unexpected end of input/s,
    );
    expect(error.cause).toBeInstanceOf(Error);
    expect(error.cause.message).toMatch(/Unexpected end of input/);
  });

  it('rejects characters the MathLex lexer does not know', () => {
    expect(() => parseMathExpression('x $ y')).toThrow(
      /^MathLex parsing error:/,
    );
  });
});

describe('arithmetic', () => {
  it.each([
    ['x+y', [5, 3], 8],
    ['x-y', [5, 3], 2],
    ['x*y', [5, 3], 15],
    ['x/y', [6, 3], 2],
    ['x&/y', [6, 3], 2],
    ['x&:y', [6, 3], 2],
    ['x%y', [7, 3], 1],
    ['x mod y', [7, 3], 1],
    ['x^y', [2, 10], 1024],
    ['x**y', [2, 10], 1024],
    ['x&^2', [7], 49],
    ['-x', [4], -4],
    ['+x', [4], 4],
    ['x+-y', [5, 3], 2],
    ['|x|', [-4], 4],
    ['x +/- y', [5, 3], 8],
    ['x -/+ y', [5, 3], 2],
  ])('%s with %j evaluates to %j', (expression, args, expected) => {
    expect(compile(expression)(...args)).toBe(expected);
    expect(warn).not.toHaveBeenCalled();
  });

  it('keeps the grouping of parenthesised sub-expressions', () => {
    expect(body('(x+1)*2')).toBe('(x + 1) * 2');
    expect(compile('(x+1)*2')(3)).toBe(8);
    expect(compile('x+1*2')(3)).toBe(5);
  });

  it('parenthesises both sides of a division', () => {
    expect(body('1/2/3')).toBe('((1) / (2)) / (3)');
    expect(compile('1/2/3')()).toBeCloseTo(1 / 6, 12);
    expect(compile('x/(y+1)')(8, 3)).toBe(2);
    expect(compile('x^(1/2)')(9)).toBe(3);
  });

  it('keeps floating point literals', () => {
    expect(body('3.5')).toBe('3.5');
    expect(compile('x*2.5')(4)).toBe(10);
  });
});

describe('constants', () => {
  it.each([
    ['e', 'Math.E'],
    ['pi', 'Math.PI'],
    ['oo', 'Infinity'],
    ['infinity', 'Infinity'],
    ['#pi', 'Math.PI'],
    ['#e', 'Math.E'],
    ['true', 'true'],
    ['false', 'false'],
  ])('%s becomes %s and is not a parameter', (expression, expected) => {
    const result = parseMathExpression(expression);

    expect(result.jsFunctionString).toBe(`function() { return ${expected}; }`);
    expect(result.variables).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('evaluates expressions that mix constants and variables', () => {
    expect(compile('e^x')(2)).toBeCloseTo(Math.exp(2), 12);
    expect(compile('2*pi*r')(1)).toBeCloseTo(2 * Math.PI, 12);
  });

  it('flags constants that have no JavaScript counterpart', () => {
    expect(body('#R')).toBe('/*unsupported_constant:R*/');
    expect(warn).toHaveBeenCalledWith('Unsupported constant: R');
  });
});

describe('variable names', () => {
  // Set: found by fuzz/fuzz_mathparser.cjs, a parameter named Set shadowed
  // the constructor that set literals call.
  it.each([
    'Math',
    'eval',
    'toString',
    'valueOf',
    'hasOwnProperty',
    'NaN',
    'Set',
  ])('refuses %s as a variable', (name) => {
    const result = parseMathExpression(name);

    expect(result.jsFunctionString).toBe(
      `function() { return /*forbidden_var:${name}*/; }`,
    );
    expect(result.variables).toEqual([]);
    expect(warn).toHaveBeenCalledWith(
      `Forbidden variable name encountered: ${name}`,
    );
  });

  it('does not take names inherited from Object.prototype for constants', () => {
    // `constructor` exists on every object, but it is not one of the special
    // constants, so it must come out as the ordinary variable the user typed.
    const result = parseMathExpression('constructor+1');

    expect(result.variables).toEqual(['constructor']);
    expect(result.jsFunctionString).toBe(
      'function(constructor) { return constructor + 1; }',
    );
    expect(compile('constructor+1')(2)).toBe(3);
  });

  it('keeps identifiers with underscores and digits intact', () => {
    expect(parseMathExpression('x_1+x_2').variables).toEqual(['x_1', 'x_2']);
    expect(compile('x_1+x_2')(1, 2)).toBe(3);
  });
});

describe('functions', () => {
  it.each([
    ['sin', Math.sin, 0.5],
    ['cos', Math.cos, 0.5],
    ['tan', Math.tan, 0.5],
    ['asin', Math.asin, 0.5],
    ['acos', Math.acos, 0.5],
    ['atan', Math.atan, 0.5],
    ['sinh', Math.sinh, 0.5],
    ['cosh', Math.cosh, 0.5],
    ['tanh', Math.tanh, 0.5],
    ['log', Math.log, 2.5],
    ['ln', Math.log, 2.5],
    ['log10', Math.log10, 2.5],
    ['log2', Math.log2, 2.5],
    ['exp', Math.exp, 2.5],
    ['sqrt', Math.sqrt, 2.5],
    ['abs', Math.abs, -2.5],
    ['floor', Math.floor, 2.5],
    ['ceil', Math.ceil, 2.5],
  ])('%s(x) is computed with the matching Math function', (name, fn, x) => {
    expect(compile(`${name}(x)`)(x)).toBe(fn(x));
    expect(warn).not.toHaveBeenCalled();
  });

  it('does not treat the function name as a variable', () => {
    expect(parseMathExpression('sin(x)^2+cos(x)^2').variables).toEqual(['x']);
    expect(compile('sin(x)^2+cos(x)^2')(0.3)).toBeCloseTo(1, 12);
  });

  it('computes the n-th root', () => {
    expect(body('root(x,3)')).toBe('Math.pow(x, 1/3)');
    expect(compile('root(x,3)')(27)).toBeCloseTo(3, 12);
  });

  it('flags root() called without a degree', () => {
    expect(body('root(x)')).toBe('/* root(x) */');
    expect(warn).toHaveBeenCalledWith('Invalid arguments for root function: 1');
  });

  it('leaves unknown functions as a placeholder, never a call to a global', () => {
    // A plain call would run whatever global has the typed name: fetch(x),
    // alert(x), ... (found by fuzz/fuzz_mathparser.cjs).
    const result = parseMathExpression('f(x,y)');

    expect(result.jsFunctionString).toBe(
      'function(x, y) { return /* f(x,y) */; }',
    );
    expect(result.variables).toEqual(['x', 'y']);
    expect(warn).toHaveBeenCalledWith('Unknown function: f');
    expect(body('alert(x)')).toBe('/* alert(x) */');
    expect(compile('fetch(x)')(1)).toBeUndefined();
  });

  it('refuses a call whose callee is not a name', () => {
    expect(body('(1+2)(3)')).toBe('/* invalid_function_name */');
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['csc(x)', '/* csc(x) */'],
    ['sec(x)', '/* sec(x) */'],
    ['acoth(x)', '/* acoth(x) */'],
    ['sum(i,i,1,n)', '/* sum(i,i,1,n) */'],
    ['prod(x)', '/* prod(x) */'],
    ['Union(x)', '/* Union(x) */'],
    ['Intersect(x)', '/* Intersect(x) */'],
    ['lim(f,x,0)', '/* limit(f,x,0) */'],
    ['limit(f,x,0)', '/* limit(f,x,0) */'],
    ['int(x^2,x,0,1)', '/* integral(Math.pow(x, 2),x,0,1) */'],
    ['&int x^2 &d x', '/* integral(Math.pow(x, 2),x) */'],
    ['integral(x)', '/* integral(x) */'],
    ['diff(f,x)', '/* diff(f,x) */'],
    ['pdiff(f,x)', '/* pdiff(f,x) */'],
    ['grad(f)', '/* grad(f) */'],
    ['div(f)', '/* div(f) */'],
    ['curl(f)', '/* curl(f) */'],
    ['comb(n,k)', '/* combination(n,k) */'],
    ['combination(n,k)', '/* combination(n,k) */'],
    ['perm(n,k)', '/* permutation(n,k) */'],
    ['Gamma(x)', '/* Gamma(x) */'],
  ])('leaves %s as a placeholder, not as code', (expression, expected) => {
    expect(body(expression)).toBe(expected);
  });
});

describe('comparison and logic', () => {
  it.each([
    ['x=y', [2, 2], true],
    ['x=y', [2, 3], false],
    ['x!=y', [2, 3], true],
    ['x!=y', [2, 2], false],
    ['x<y', [2, 3], true],
    ['x<y', [3, 3], false],
    ['x<=y', [3, 3], true],
    ['x<=y', [4, 3], false],
    ['x>y', [4, 3], true],
    ['x>y', [3, 3], false],
    ['x>=y', [3, 3], true],
    ['x>=y', [2, 3], false],
    ['x === y', [2, 2], true],
    ['x !== y', [2, 2], false],
    ['x|y', [3, 9], true],
    ['x|y', [4, 9], false],
    ['x /| y', [4, 9], true],
    ['x /| y', [3, 9], false],
  ])('%s with %j is %j', (expression, args, expected) => {
    expect(compile(expression)(...args)).toBe(expected);
  });

  const truthTable = [
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ];

  it.each([
    ['a && b', (a, b) => a && b],
    ['a || b', (a, b) => a || b],
    ['a xor b', (a, b) => a !== b],
    ['a <-> b', (a, b) => a === b],
    ['a -> b', (a, b) => !a || b],
    // "a if b" is b -> a: MathLex swaps the operands for us.
    ['a if b', (a, b) => !b || a],
  ])('%s follows its truth table', (expression, expected) => {
    const fn = compile(expression);

    for (const [a, b] of truthTable) {
      expect(fn(a, b)).toBe(expected(a, b));
    }
  });

  it('translates nested iff and xor in linear time and size', () => {
    // Found by fuzz/fuzz_mathparser.cjs: each level used to repeat both
    // operands, so 24 nested `<->` took seconds and megabytes of code.
    const depth = 24;
    const iff =
      Array.from({ length: depth }, () => '[a <-> ').join('') +
      'b' +
      ']'.repeat(depth);
    const start = Date.now();
    const { jsFunctionString } = parseMathExpression(iff);
    expect(Date.now() - start).toBeLessThan(1000);
    expect(jsFunctionString.length).toBeLessThan(40 * depth);
    expect(compile('(a <-> b) xor (a <-> b)')(true, false)).toBe(false);
    expect(compile('(a xor b) <-> (b xor a)')(true, false)).toBe(true);
  });

  it('negates', () => {
    expect(compile('!a')(true)).toBe(false);
    expect(compile('not a')(false)).toBe(true);
    expect(compile('a && !b')(true, false)).toBe(true);
  });
});

describe('collections', () => {
  it('builds sets', () => {
    expect(compile('{1,2,x}')(2)).toEqual(new Set([1, 2]));
    expect(compile('{}')()).toEqual(new Set());
  });

  it('builds arrays from lists and vectors', () => {
    expect(compile('[1,x,3]')(2)).toEqual([1, 2, 3]);
    expect(compile('<1,x,3>')(2)).toEqual([1, 2, 3]);
  });

  it('describes ranges together with their open and closed ends', () => {
    expect(body('[: 0, 1 :]')).toBe(
      '/* range(0, 1, inclusive_start, inclusive_end) */',
    );
    expect(body('(: 0, 1 :)')).toBe(
      '/* range(0, 1, exclusive_start, exclusive_end) */',
    );
    expect(body('[: a, b :)')).toBe(
      '/* range(a, b, inclusive_start, exclusive_end) */',
    );
  });
});

describe('notation without a JavaScript translation', () => {
  it.each([
    ['x!', '/* factorial(x) */'],
    ["f'", '/* prime(f) */'],
    ['x.', '/* 1-dot_derivative(x) */'],
    ['x..', '/* 2-dot_derivative(x) */'],
    ['&pd x', '/* partial(x) */'],
    ['&D x', '/* change(x) */'],
    ['&del f', '/* gradient(f) */'],
    ['&div f', '/* divergence(f) */'],
    ['&curl f', '/* curl(f) */'],
    ['x &^ y', '/* superscript(x, y) */'],
    ['x&_1', '/* subscript(x, 1) */'],
    ['||x||', '/* norm(x) */'],
    ['a union b', '/* union(a, b) */'],
    ['a intersect b', '/* intersection(a, b) */'],
    ['a\\b', '/* setDifference(a, b) */'],
    ['a subset b', '/* isSubset(a, b) */'],
    ['a superset b', '/* isSuperset(a, b) */'],
    ['a psubset b', '/* isProperSubset(a, b) */'],
    ['a psuperset b', '/* isProperSuperset(a, b) */'],
    ['a in b', '/* b.has(a) */'],
    ['a &. b', '/* dotProduct(a, b) */'],
    ['a &x b', '/* crossProduct(a, b) */'],
    ['a &w b', '/* wedgeProduct(a, b) */'],
    ['a &ox b', '/* tensorProduct(a, b) */'],
    ['&v x', '/* vectorizer(x) */'],
    ['&u x', '/* unitVectorizer(x) */'],
    ['<x|', '/* bra(x) */'],
    ['|x>', '/* ket(x) */'],
    ['<: x | y :>', '/* braKet(x, y) */'],
    ['a :: b', '/* ratio_equal(a, b) */'],
    ['a ~ b', '/* similar(a, b) */'],
    ['a ~= b', '/* congruent(a, b) */'],
    ['a parallel b', '/* parallel(a, b) */'],
    ['a perp b', '/* perpendicular(a, b) */'],
    ['forall x -> y', '/* forall(x, y) */'],
    ['exists x : y', '/* exists(x, y) */'],
    ['unique x : y', '/* unique(x, y) */'],
    ['&D x', '/* change(x) */'],
    // MathLex lists a set builder's conditions; each is translated.
    ['{x : x > 0}', '/* setBuilder(x, (x > 0)) */'],
  ])('leaves %s as the placeholder %s', (expression, expected) => {
    expect(body(expression)).toBe(expected);
    expect(warn).not.toHaveBeenCalled();
  });

  it('reads empty parentheses as zero', () => {
    expect(body('()')).toBe('(0)');
    expect(compile('()')()).toBe(0);
  });

  it('flags node types it does not know at all', () => {
    expect(body('f@g')).toBe('/* unsupported_token:Compose */');
    expect(warn).toHaveBeenCalledWith('Unhandled MathLex node type: Compose', [
      'Compose',
      ['Variable', 'f'],
      ['Variable', 'g'],
    ]);
  });
});

describe('placeholders inside expressions', () => {
  // Found by fuzz/fuzz_mathparser.cjs: a placeholder used as an operand left
  // `x + /* factorial(y) */`, which does not compile, and a placeholder
  // holding another ended at the inner `*/`, so the rest ran as code.
  it.each([
    ['2^(3!)', '/* Math.pow(2, (/* factorial(3) * /)) */'],
    ['x + y!', '/* x + /* factorial(y) * / */'],
    ['x*Math', '/* x * /*forbidden_var:Math* / */'],
  ])('turns all of %s into one placeholder', (expression, expected) => {
    expect(body(expression)).toBe(expected);
    expect(compile(expression)(1)).toBeUndefined();
  });

  it('keeps a placeholder inside another one a comment', () => {
    // Before: `/* union(/* factorial(a) */, b) */`, where `, b) */` was code.
    expect(body('a union b!')).toBe('/* union(a, /* factorial(b) * /) */');
    const code = body('(a!) union (fetch(x)) union (b!)');
    expect(code.startsWith('/*')).toBe(true);
    expect(code.indexOf('*/')).toBe(code.length - 2);
    expect(
      compile('(a!) union (fetch(x)) union (b!)')(1, 2, 3),
    ).toBeUndefined();
  });
});

describe('repeated signs', () => {
  // Found by fuzz/fuzz_mathparser.cjs: `--x` came out as JavaScript's
  // decrement, which subtracts one from x (or does not compile at all).
  it.each([
    ['--x', '-(-x)', 5],
    ['++x', '+(+x)', 5],
    ['-+x', '-(+x)', -5],
    ['---x', '-(-(-x))', -5],
    ['1----x', '1 - -(-(-x))', 6],
  ])('%s becomes %s', (expression, expected, value) => {
    expect(body(expression)).toBe(expected);
    expect(compile(expression)(5)).toBe(value);
  });
});

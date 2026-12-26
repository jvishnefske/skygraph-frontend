# Fuzzing the math parser

`fuzz_mathparser.cjs` is a [Jazzer.js](https://github.com/CodeIntelligenceTesting/jazzer.js)
target for `parseMathExpression` in `app/utils/mathParser.js`. The function
turns text the user types into a JavaScript function string meant to be
compiled, so the target checks the string as code:

- the only exception is the documented `MathLex parsing error`;
- `jsFunctionString` parses as one anonymous function expression (with
  `@babel/parser`: the code is read as a syntax tree and never compiled or
  run, which leaves Jazzer.js's remote-code-execution detector watching
  `eval` and `Function` for any call made by the parser itself);
- its parameters are exactly `variables`, each a plain identifier, and its
  body is a single `return`;
- every node of the returned expression is a kind the translation writes
  (arithmetic, comparison and logical operators, calls, arrays, `new Set`,
  number and boolean literals), and it names nothing but those parameters,
  `Math` and its own properties, `Infinity` and `Set`: no input reaches any
  other global. Placeholders are comments, so they are not in the tree.

MathLex is loaded as a global by `test/setup/mathlex.cjs`, exactly as for the
Jest suite. The seeds in `corpus/mathparser/` are the expressions from
`test/spec/mathParser.test.js` plus a few nested placeholders.

## Running

```sh
make install
make fuzz                    # 60 s
make fuzz FUZZ_SECONDS=600
```

New inputs go to `fuzz/work/` (git-ignored). A failure writes
`fuzz/artifacts/mathparser-crash-*`; replay it with
`./node_modules/.bin/jazzer fuzz/fuzz_mathparser.cjs fuzz/artifacts/<file> -i app/ --sync`,
fix the parser, and pin the input in `test/spec/mathParser.test.js`.

CI: `.github/workflows/fuzz.yml` runs the target for 60 s on pull requests
and pushes to main, 600 s nightly, and any length by `workflow_dispatch`;
crashing inputs are uploaded as artifacts.

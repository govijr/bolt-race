# Bolt

A small interpreted language for agents writing short programs. Bolt uses JSON literals,
one loop, and functions that return their last expression. The TypeScript interpreter
runs directly on Node.js 22.18+ (24.3+ on the 24.x line). No runtime dependencies.

```sh
./bolt run examples/fibonacci.bolt    # 55
npm link                              # put bolt on your PATH
bolt run examples/counter.bolt        # 1, 2, 1 on separate lines
npm test                              # CLI and interpreter tests
```

## Write a program

```bolt
sum := fn(xs) {
  total := 0
  for x in xs { total = total + x }
  total
}
print(sum([2, 3, 5]))  # 10
```

- Put one statement per line. Use `#` for comments. Blocks introduce local scope.
- `x := value` defines a name. `x = value` updates the nearest binding.
  Functions capture bindings, so a closure can update an outer variable.
- `if test { a } else { b }` evaluates only the chosen branch. A missing branch
  yields `null`. Conditions require booleans.
- Use JSON numbers, strings, booleans, `null`, lists and objects. Index lists
  from zero and objects by string. Write with `xs[0] = 3` or `obj["k"] = 3`.
  Missing keys yield `null`. Out-of-bounds indices fail.
- Operators, tightest first, are unary `! -`, then `* / %`, `+ -`, `< <= > >=`,
  `== !=`, `&&`, `||`. Numbers use double precision. `+` also joins two strings.
  Lists, objects and functions compare by identity.

| Built-in | Result |
| --- | --- |
| `print(x)` | Writes one line, with strings unquoted and other data as JSON |
| `range(start, end, step)` | List up to but excluding end. Positive step defaults to 1 |
| `len(x)` | Count of list items, object keys or Unicode code points |
| `push(xs, x)` | Appends in place |
| `split(text, sep)` | List of substrings |
| `parse(text)`, `json(x)` | Decode and encode JSON |

## Handle a failure

`bolt run test/divide.bolt` exits with status 1 and writes one JSON object to stderr.
Lines start at 1. Line 0 means the error has no source location.

```json
{"line":2,"cause":"Division by zero","fix":"Check that the divisor != 0"}
```

See [examples](examples/) for all eight programs. For static checks, run
`npm install` followed by `npm run check`.

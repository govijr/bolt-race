# Bolt

Bolt is a small interpreted language for agents. It uses JSON literals, one
binding syntax, and machine-readable errors. The TypeScript interpreter has
no runtime dependencies.

```sh
# Node.js 20+ and npm
npm ci                     # installs dev dependencies and builds dist/
npm link                   # puts bolt on PATH
bolt run examples/word-count.bolt
npm test                   # rebuilds and checks all eight examples and errors
```

Without a global link, use `node dist/cli.js run examples/word-count.bolt`.
Run `npm run build` after changing TypeScript.

```bolt
# A closure captures mutable names.
counter := fn(n) {
  return fn() {
    n = n + 1
    return n
  }
}
next := counter(0)
for i in range(0, 3) {
  print({"index": i, "count": next()})
}
```

## Language in one page

| Task | Syntax |
| --- | --- |
| Define / update | `x := 1` / `x = x + 1` |
| Data | `null`, `true`, `false`, `2.5`, `"text"`, `[1, 2]`, `{"k": x}` |
| Read / write | `xs[0]`, `obj["k"] = 3` |
| Branch | `if x < 0 { print("neg") } else if x == 0 { print("zero") } else { print("pos") }` |
| Iterate | `for x in range(1, 4) { print(x) }` prints 1, 2, 3 |
| Function | `add := fn(a, b) { return a + b }` then `print(add(2, 3))` |

One statement per line. `#` starts a comment. Blocks introduce scopes;
`=` updates the nearest existing name. Functions without `return` yield
`null`. Lists are zero-based and fixed-length. Missing object keys yield
`null`. Objects and lists compare by identity.

Operators, tightest first: calls and indexing, unary `- !`, `* / %`, `+ -`,
`< <= > >=`, `== !=`, `&&`, `||`. Math uses finite double-precision numbers;
`+` also joins two strings. Conditions require booleans. No implicit conversions.

Built-ins: `print(x)` writes one line, `str(x)` renders text, `json(x)` encodes,
`parse(text)` decodes, `lower(text)`, `split(text, separator)`, `len(x)`,
`keys(obj)`, `range(start, end)` (exclusive end, at most a million items).
Calls nest up to 256 deep.

## Errors

Bolt parses before execution. On failure it exits 1 and writes one JSON
object to stderr. Lines start at 1; 0 means no source location. For `print(x)`:

```json
{"line":1,"cause":"Unknown name x","fix":"Define x with := before use"}
```

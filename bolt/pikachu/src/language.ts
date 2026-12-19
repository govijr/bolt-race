import { binary, bool, fail, globals, index, Scope, type Value } from "./runtime.js"

type Token = { text: string, line: number }
const identifier = /^[a-zA-Z_]\w*$/
const reserved = new Set(["if", "else", "for", "in", "fn", "return", "true", "false", "null"])
const precedence = new Map(
  ["||", "&&", "== !=", "< > <= >=", "+ -", "* / %"].flatMap((group, i) =>
    group.split(" ").map(op => [op, i + 1] as const))
)

function lex(source: string) {
  const tokens: Token[] = []
  const lines = source.split(/\r\n?|\n/)
  const pattern = /\s+|#.*|"(?:\\.|[^"\\])*"|[a-zA-Z_]\w*|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|:=|==|!=|<=|>=|&&|\|\||./gu
  lines.forEach((row, i) => {
    for (const [text] of row.matchAll(pattern)) {
      if (/^[\s#]/.test(text)) continue
      if (text === '"') fail(i + 1, "Unclosed string", 'Add a closing " on this line')
      tokens.push({ text, line: i + 1 })
    }
  })
  tokens.push({ text: "", line: tokens.at(-1)?.line ?? 1 })
  return tokens
}

// Parsing produces evaluators. Only a return statement yields a non-undefined result.
type Statement = (scope: Scope) => Value | undefined
type Expr = ((scope: Scope) => Value) & { set?: (scope: Scope, rhs: Expr) => void }

export function run(source: string, output: (text: string) => void) {
  const tokens = lex(source)
  let pos = 0, functionDepth = 0, calls = 0
  const peek = () => tokens[pos]
  const sameLine = () => tokens[pos - 1].line === peek().line
  function take(text: string) {
    if (peek().text !== text) return false
    pos++
    return true
  }
  function expect(text: string) {
    if (!take(text)) fail(peek().line, `Expected '${text}'`, `Insert '${text}' before ${peek().text || "end of file"}`)
  }
  function name() {
    const token = peek()
    if (!identifier.test(token.text) || reserved.has(token.text))
      fail(token.line, "Expected a name", "Use a non-keyword identifier like item")
    pos++
    return token.text
  }
  function items<T>(end: string, parse: () => T) {
    const values: T[] = []
    if (!take(end)) {
      do { values.push(parse()) } while (take(","))
      expect(end)
    }
    return values
  }
  function block(top = false): Statement {
    if (!top) expect("{")
    const body: Statement[] = []
    while (peek().text && (top || peek().text !== "}")) {
      body.push(statement())
      if (peek().text && peek().text !== "}" && sameLine())
        fail(peek().line, `Unexpected '${peek().text}'`, "Put each statement on its own line")
    }
    if (!top) expect("}")
    return scope => {
      for (const step of body) {
        const result = step(scope)
        if (result !== undefined) return result
      }
    }
  }
  function statement(): Statement {
    const { text, line } = peek()
    if (take("return")) {
      if (!functionDepth) fail(line, "Return outside function", "Use return inside fn or print the result")
      return expression()
    }
    if (take("if")) {
      const condition = expression()
      const yes = block()
      const no = take("else") ? (peek().text === "if" ? statement() : block()) : undefined
      return scope => (bool(condition(scope), line) ? yes : no)?.(new Scope(scope))
    }
    if (take("for")) {
      const variable = name()
      expect("in")
      const sequence = expression()
      const body = block()
      return scope => {
        const values = sequence(scope)
        if (!Array.isArray(values)) fail(line, "Expected a list after in", "Use a list, keys(object) or range(start, end)")
        for (const value of values) {
          const child = new Scope(scope)
          child.define(variable, value, line)
          const result = body(child)
          if (result !== undefined) return result
        }
      }
    }
    if (tokens[pos + 1]?.text === ":=") {
      name()
      expect(":=")
      const rhs = expression()
      return scope => { scope.define(text, rhs(scope), line); return undefined }
    }
    const left = expression()
    if (take("=")) {
      const set = left.set
      if (!set) fail(line, "Invalid assignment", "Assign to a name or an indexed value")
      const rhs = expression()
      return scope => { set(scope, rhs); return undefined }
    }
    return scope => { left(scope); return undefined }
  }

  function expression(min = 1): Expr {
    let result = atom()
    while (sameLine()) {
      const { text, line } = peek()
      const left = result
      if (take("(")) {
        const args = items(")", () => expression())
        result = scope => {
          const fn = left(scope)
          if (typeof fn !== "function") fail(line, "Not callable", "Use a function before (")
          return fn(args.map(arg => arg(scope)), line)
        }
      } else if (take("[")) {
        const key = expression()
        expect("]")
        result = scope => index(left(scope), key(scope), line)
        result.set = (scope, rhs) => index(left(scope), key(scope), line, rhs(scope))
      } else {
        const rank = precedence.get(text)
        if (!rank || rank < min) break
        pos++
        const right = expression(rank + 1)
        result = scope => {
          const a = left(scope)
          if (text === "&&") return bool(a, line) && bool(right(scope), line)
          if (text === "||") return bool(a, line) || bool(right(scope), line)
          return binary(text, a, right(scope), line)
        }
      }
    }
    return result
  }

  function literal(): Value {
    const { text, line } = tokens[pos++]
    try {
      const value = JSON.parse(text)
      if (typeof value !== "number" || Number.isFinite(value)) return value
    } catch {}
    fail(line, `Invalid literal ${text}`, "Use a finite JSON number or a string with JSON escapes")
  }
  function atom(): Expr {
    const { text, line } = peek()
    if (take("-") || take("!")) {
      const arg = expression(7)
      return scope => text === "!" ? !bool(arg(scope), line) : binary("*", -1, arg(scope), line)
    }
    if (take("(")) {
      const inner = expression()
      expect(")")
      return inner
    }
    if (take("[")) {
      const values = items("]", () => expression())
      return scope => values.map(value => value(scope))
    }
    if (take("{")) {
      const entries = items("}", () => {
        if (!peek().text.startsWith('"')) fail(peek().line, "Expected a string key", 'Quote the key like "id"')
        const key = literal() as string
        expect(":")
        return { key, value: expression() }
      })
      return scope => Object.fromEntries(entries.map(({ key, value }) => [key, value(scope)]))
    }
    if (take("fn")) {
      expect("(")
      const params = items(")", name)
      if (new Set(params).size !== params.length) fail(line, "Duplicate parameter", "Give each parameter a unique name")
      functionDepth++
      const body = block()
      functionDepth--
      return captured => (args, at) => {
        if (args.length !== params.length) fail(at, "Wrong argument count", `Pass ${params.length} argument(s)`)
        if (++calls > 256) fail(at, "Call depth exceeded", "Check the recursion base case or use a loop")
        const local = new Scope(captured)
        params.forEach((param, i) => local.define(param, args[i], at))
        const result = body(local)
        calls--
        return result ?? null
      }
    }
    if (/^["0-9]|^(true|false|null)$/.test(text)) {
      const value = literal()
      return () => value
    }
    if (!identifier.test(text) || reserved.has(text))
      fail(line, `Expected expression, found ${text || "end of file"}`, "Provide a literal, name or function call")
    name()
    const read: Expr = scope => scope.read(text, line)
    read.set = (scope, rhs) => scope.update(text, rhs(scope), line)
    return read
  }

  const program = block(true)
  program(globals(output))
}

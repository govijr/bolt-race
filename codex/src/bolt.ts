import { arity, binary, bool, fail, globals, Scope, slot, type Value } from "./runtime.ts"
export { BoltError } from "./runtime.ts"

type Token = { text: string, line: number }
type Eval = (scope: Scope) => Value
type Expr = { read: Eval, target?: (scope: Scope) => { set(v: Value): void } }

function lex(source: string) {
  const tokens: Token[] = []
  const pattern = /[ \t\r]+|#[^\n]*|\n|"(?:[^"\\\n]|\\[^\n])*"|[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?|[a-zA-Z_]\w*|:=|==|!=|<=|>=|&&|\|\||[(){}\[\],:+*/%!=<>-]/y
  let line = 1
  while (pattern.lastIndex < source.length) {
    const at = pattern.lastIndex
    const match = pattern.exec(source)
    if (!match) {
      if (source[at] === '"') fail(line, "Unclosed string", "Add a closing double quote")
      fail(line, "Unexpected character " + source[at], "Remove it or quote it as text")
    }
    const text = match[0]
    if (text === "\n") line++
    else if (!/^[ \t\r#]/.test(text)) tokens.push({ text, line })
  }
  tokens.push({ text: "", line: tokens.at(-1)?.line ?? 1 })
  return tokens
}

const precedence: Record<string, number> = {
  "||": 1, "&&": 2, "==": 3, "!=": 3, "<": 4, ">": 4, "<=": 4, ">=": 4,
  "+": 5, "-": 5, "*": 6, "/": 6, "%": 6
}
const reserved = new Set(["if", "else", "for", "in", "fn", "true", "false", "null"])
function isName(t: string) { return /^[a-zA-Z_]/.test(t) && !reserved.has(t) }

function stringLiteral(t: Token): string {
  if (!t.text.startsWith('"')) fail(t.line, "Expected string key", "Use double quotes around object keys")
  try { return JSON.parse(t.text) }
  catch { return fail(t.line, "Invalid string", "Use JSON string escapes") }
}

// Each parsed expression produces an evaluator. Parsing finishes before any I/O.
function compile(tokens: Token[]): Eval {
  let i = 0
  let callDepth = 0
  const peek = () => tokens[i]
  const take = () => tokens[i++]
  function accept(text: string) {
    if (peek().text !== text) return false
    i++
    return true
  }
  function expect(text: string) {
    if (!accept(text)) fail(peek().line, "Expected " + text, "Insert " + text + " before " + (peek().text || "end of file"))
  }
  function name() {
    if (!isName(peek().text)) fail(peek().line, "Expected name", "Use an identifier like item")
    return take().text
  }
  function series<T>(end: string, parse: () => T) {
    const items: T[] = []
    if (!accept(end)) {
      do { items.push(parse()) } while (accept(","))
      expect(end)
    }
    return items
  }
  function block(): Eval {
    expect("{")
    const body = statements()
    expect("}")
    return s => body(new Scope(s))
  }
  function statements(): Eval {
    const body: Eval[] = []
    while (peek().text && peek().text !== "}") {
      body.push(statement())
      if (peek().text && peek().text !== "}" && peek().line === tokens[i - 1].line)
        fail(peek().line, "Unexpected " + peek().text, "Put each statement on its own line or check for a missing operator")
    }
    return s => {
      let result: Value = null
      for (const step of body) result = step(s)
      return result
    }
  }
  function statement(): Eval {
    const { line, text } = peek()
    if (accept("for")) {
      const id = name()
      expect("in")
      const items = expression().read
      const body = block()
      return s => {
        const values = items(s)
        if (!Array.isArray(values)) fail(line, "Expected list after in", "Iterate over a list or range(start, end)")
        for (const value of values.slice()) {
          const local = new Scope(s)
          local.define(id, value, line)
          body(local)
        }
        return null
      }
    }
    if (isName(text) && tokens[i + 1].text === ":=") {
      i += 2
      const init = expression().read
      return s => { s.define(text, init(s), line); return null }
    }
    const left = expression()
    if (!accept("=")) return left.read
    const target = left.target
    if (!target) fail(line, "Invalid assignment", "Assign to a name or indexed item")
    const value = expression().read
    return s => { target(s).set(value(s)); return null }
  }

  function atom(): Expr {
    const token = take()
    const { text, line } = token
    if (text === "(") {
      const inner = expression()
      expect(")")
      return inner
    }
    if (text === "-" || text === "!") {
      const operand = expression(7).read
      return { read: s => text === "!" ? !bool(operand(s), line) : binary("-", 0, operand(s), line) }
    }
    if (text === "[") {
      const items = series("]", () => expression().read)
      return { read: s => items.map(item => item(s)) }
    }
    if (text === "{") {
      const keys = new Set<string>()
      const fields = series("}", () => {
        const key = stringLiteral(peek())
        if (keys.has(key)) fail(peek().line, "Duplicate key " + key, "Use a unique key")
        keys.add(key)
        take()
        expect(":")
        return { key, value: expression().read }
      })
      return { read: s => Object.fromEntries(fields.map(f => [f.key, f.value(s)])) }
    }
    if (text === "fn") {
      expect("(")
      const params = series(")", name)
      if (new Set(params).size !== params.length) fail(line, "Duplicate parameter", "Give each parameter a unique name")
      const body = block()
      return { read: outer => (args, callLine) => {
        arity(args, params.length, callLine)
        const local = new Scope(outer)
        params.forEach((p, j) => local.define(p, args[j], line))
        return body(local)
      } }
    }
    if (text === "if") {
      const test = expression().read
      const yes = block()
      const no = accept("else") ? block() : () => null
      return { read: s => bool(test(s), line) ? yes(s) : no(s) }
    }
    if (isName(text)) return {
      read: s => s.resolve(text, line).vars.get(text)!,
      target: s => {
        const vars = s.resolve(text, line).vars
        return { set: v => vars.set(text, v) }
      }
    }
    let value: Value
    if (text.startsWith('"')) value = stringLiteral(token)
    else if (/^\d/.test(text)) {
      value = Number(text)
      if (!Number.isFinite(value)) fail(line, "Number overflow", "Use a smaller number")
    } else if (text === "true" || text === "false") value = text === "true"
    else if (text === "null") value = null
    else fail(line, "Expected expression, got " + (text || "end of file"), "Supply a value or name")
    return { read: () => value }
  }

  function expression(min = 1): Expr {
    let left = atom()
    while (peek().line === tokens[i - 1].line) {
      const { text, line } = peek()
      const read: Eval = left.read
      if (accept("(")) {
        const args = series(")", () => expression().read)
        left = { read: s => {
          const fn = read(s)
          if (typeof fn !== "function") fail(line, "Value is not callable", "Use a function before (")
          const values = args.map(arg => arg(s))
          if (callDepth >= 256) fail(line, "Call depth exceeded", "Check the base case or use a for loop")
          callDepth++
          try { return fn(values, line) }
          finally { callDepth-- }
        } }
      } else if (accept("[")) {
        const key = expression().read
        expect("]")
        const target = (s: Scope) => slot(read(s), key(s), line)
        left = { read: s => target(s).get(), target }
      } else {
        if (!Object.hasOwn(precedence, text) || precedence[text] < min) break
        take()
        const right = expression(precedence[text] + 1).read
        left = { read: s => {
          if (text === "&&") return bool(read(s), line) && bool(right(s), line)
          if (text === "||") return bool(read(s), line) || bool(right(s), line)
          return binary(text, read(s), right(s), line)
        } }
      }
    }
    return left
  }
  const program = statements()
  if (peek().text) fail(peek().line, "Unexpected }", "Remove the extra }")
  return program
}

export function run(source: string, write: (text: string) => void) {
  try {
    compile(lex(source))(globals(write))
  } catch (error) {
    if (error instanceof RangeError) fail(0, "Interpreter limit reached", "Reduce recursion, nesting or data size")
    throw error
  }
}

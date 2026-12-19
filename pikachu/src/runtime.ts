export type Value = null | boolean | number | string | Value[] | Dict | Callable
type Dict = { [key: string]: Value }
type Callable = (args: Value[], line: number) => Value

export class Diagnostic {
  constructor(public line: number, public cause: string, public fix: string) {}
}

export function fail(line: number, cause: string, fix: string): never {
  throw new Diagnostic(line, cause, fix)
}

export class Scope {
  private names = new Map<string, Value>()
  constructor(private parent?: Scope) {}

  define(name: string, value: Value, line: number) {
    if (this.names.has(name)) fail(line, `${name} already defined`, `Use ${name} = to update it`)
    this.names.set(name, value)
  }

  owner(name: string, line: number): Scope {
    if (this.names.has(name)) return this
    if (this.parent) return this.parent.owner(name, line)
    fail(line, `Unknown name ${name}`, `Define ${name} with := before use`)
  }

  read(name: string, line: number) {
    return this.owner(name, line).names.get(name)!
  }

  update(name: string, value: Value, line: number) {
    this.owner(name, line).names.set(name, value)
  }
}

function dict(v: Value): v is Dict {
  return v !== null && typeof v === "object" && !Array.isArray(v)
}

function string(v: Value, line: number) {
  if (typeof v !== "string") fail(line, "Expected text", "Pass a string or convert with str(value)")
  return v
}

function number(v: Value, line: number) {
  if (typeof v !== "number" || !Number.isFinite(v))
    fail(line, "Expected a finite number", "Use a number within the supported range")
  return v
}

export function bool(v: Value, line: number) {
  if (typeof v !== "boolean") fail(line, "Expected a boolean", "Use true, false or a comparison")
  return v
}

export function binary(op: string, a: Value, b: Value, line: number): Value {
  if (op === "==") return a === b
  if (op === "!=") return a !== b
  if (op === "+" && typeof a === "string") return a + string(b, line)
  const x = number(a, line), y = number(b, line)
  if ((op === "/" || op === "%") && y === 0)
    fail(line, "Division by zero", "Check that the divisor is not zero")
  switch (op) {
    case "<": return x < y
    case ">": return x > y
    case "<=": return x <= y
    case ">=": return x >= y
    case "+": return number(x + y, line)
    case "-": return number(x - y, line)
    case "*": return number(x * y, line)
    case "/": return number(x / y, line)
    default: return number(x % y, line)
  }
}

export function index(v: Value, key: Value, line: number, write?: Value): Value {
  if (dict(v)) {
    const k = string(key, line)
    if (write !== undefined)
      Object.defineProperty(v, k, { value: write, enumerable: true, writable: true, configurable: true })
    return Object.hasOwn(v, k) ? v[k] : null
  }
  if (Array.isArray(v)) {
    const i = number(key, line)
    if (!Number.isInteger(i) || i < 0 || i >= v.length)
      fail(line, `Invalid list index ${i}`, "Use an integer from 0 to len(list) - 1")
    if (write !== undefined) v[i] = write
    return v[i]
  }
  fail(line, "Cannot index this value", "Use a list or object before [")
}

function encode(v: Value, line: number): string {
  try {
    return JSON.stringify(v, (_, item) => {
      if (typeof item === "function") throw new TypeError()
      return item
    })
  } catch {
    fail(line, "Value is not JSON data", "Remove functions and circular references")
  }
}

function str(v: Value, line: number) {
  return typeof v === "string" ? v : encode(v, line)
}

export function globals(output: (text: string) => void) {
  const scope = new Scope()
  function builtin(name: string, count: number, fn: Callable) {
    scope.define(name, (args, line) => {
      if (args.length !== count) fail(line, `Wrong argument count for ${name}`, `Pass ${count} argument(s)`)
      return fn(args, line)
    }, 1)
  }
  builtin("print", 1, ([v], line) => {
    output(str(v, line))
    return null
  })
  builtin("str", 1, ([v], line) => str(v, line))
  builtin("json", 1, ([v], line) => encode(v, line))
  builtin("parse", 1, ([v], line) => {
    const text = string(v, line)
    try {
      return JSON.parse(text, (_, item) => typeof item === "number" ? number(item, line) : item)
    } catch (error) {
      if (error instanceof Diagnostic) throw error
      fail(line, "Invalid JSON", "Use valid JSON with double-quoted keys and no trailing commas")
    }
  })
  builtin("len", 1, ([v], line) => {
    if (Array.isArray(v) || typeof v === "string") return v.length
    if (dict(v)) return Object.keys(v).length
    fail(line, "No length for this value", "Pass text, a list or an object")
  })
  builtin("keys", 1, ([v], line) => {
    if (!dict(v)) fail(line, "Expected an object", "Pass an object to keys")
    return Object.keys(v)
  })
  builtin("lower", 1, ([v], line) => string(v, line).toLowerCase())
  builtin("split", 2, ([v, sep], line) => string(v, line).split(string(sep, line)))
  builtin("range", 2, ([start, end], line) => {
    const a = number(start, line), b = number(end, line)
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || b - a > 1_000_000)
      fail(line, "Invalid range", "Use safe integer bounds with at most 1000000 items")
    return Array.from({ length: b - a }, (_, i) => a + i)
  })
  return new Scope(scope)
}

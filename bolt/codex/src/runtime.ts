export class BoltError extends Error {
  line: number
  cause: string
  fix: string
  constructor(line: number, cause: string, fix: string) {
    super(cause)
    this.line = line
    this.cause = cause
    this.fix = fix
  }
}

export function fail(line: number, cause: string, fix: string): never {
  throw new BoltError(line, cause, fix)
}

type Dict = { [key: string]: Value }
type Callable = (args: Value[], line: number) => Value
export type Value = null | boolean | number | string | Value[] | Dict | Callable

export class Scope {
  parent?: Scope
  vars = new Map<string, Value>()
  constructor(parent?: Scope) { this.parent = parent }

  define(name: string, value: Value, line: number) {
    if (this.vars.has(name)) fail(line, name + " already defined", "Use " + name + " = to update it")
    this.vars.set(name, value)
  }

  resolve(name: string, line: number): Scope {
    if (this.vars.has(name)) return this
    if (this.parent) return this.parent.resolve(name, line)
    return fail(line, "Unknown name " + name, "Define " + name + " with := before use")
  }
}

export function bool(v: Value, line: number) {
  if (typeof v !== "boolean") fail(line, "Expected boolean", "Use a comparison or true or false")
  return v
}

function num(v: Value, line: number) {
  if (typeof v !== "number") fail(line, "Expected number", "Use numeric operands")
  if (!Number.isFinite(v)) fail(line, "Number overflow", "Use smaller numbers")
  return v
}

function str(v: Value, line: number) {
  if (typeof v !== "string") fail(line, "Expected string", "Pass a double-quoted string")
  return v
}

export function binary(op: string, a: Value, b: Value, line: number): Value {
  if (op === "==") return a === b
  if (op === "!=") return a !== b
  if (op === "+" && typeof a === "string") return a + str(b, line)
  const x = num(a, line), y = num(b, line)
  if ((op === "/" || op === "%") && y === 0)
    fail(line, "Division by zero", "Check that the divisor != 0")
  switch (op) {
    case "<": return x < y
    case ">": return x > y
    case "<=": return x <= y
    case ">=": return x >= y
    case "+": return num(x + y, line)
    case "-": return num(x - y, line)
    case "*": return num(x * y, line)
    case "/": return num(x / y, line)
    case "%": return x % y
    default: return fail(line, "Unknown operator", "Check the operator")
  }
}

export function slot(obj: Value, key: Value, line: number) {
  if (Array.isArray(obj)) {
    if (typeof key !== "number" || !Number.isInteger(key) || key < 0 || key >= obj.length)
      fail(line, "Invalid list index", "Use an integer from 0 to len(list) - 1")
    return { get: () => obj[key], set: (v: Value) => { obj[key] = v } }
  }
  if (!obj || typeof obj !== "object")
    fail(line, "Cannot index this value", "Use a list or object before [")
  const k = str(key, line)
  return {
    get: () => Object.hasOwn(obj, k) ? obj[k] : null,
    set: (v: Value) => { Object.defineProperty(obj, k, { value: v, writable: true, enumerable: true, configurable: true }) }
  }
}

export function arity(args: Value[], n: number, line: number) {
  if (args.length !== n) fail(line, "Got " + args.length + " arguments", "Pass exactly " + n)
}

function encode(v: Value, line: number) {
  try {
    return JSON.stringify(v, (_, item) => {
      if (typeof item === "function") fail(line, "Cannot encode function", "Call the function first")
      return item
    })
  } catch (e) {
    if (e instanceof BoltError) throw e
    return fail(line, "Cannot encode object", "Remove cycles or reduce nesting")
  }
}

export function globals(write: (text: string) => void) {
  const scope = new Scope()
  function builtin(name: string, n: number, fn: Callable) {
    scope.define(name, (args, line) => {
      arity(args, n, line)
      return fn(args, line)
    }, 0)
  }
  builtin("print", 1, ([v], line) => {
    write(typeof v === "string" ? v : encode(v, line))
    return null
  })
  builtin("json", 1, ([v], line) => encode(v, line))
  builtin("parse", 1, ([v], line) => {
    const text = str(v, line)
    try {
      return JSON.parse(text, (_, item) => typeof item === "number" ? num(item, line) : item)
    } catch (e) {
      if (e instanceof BoltError) throw e
      return fail(line, "Invalid JSON", "Check quotes, commas and matching brackets")
    }
  })
  builtin("split", 2, ([s, sep], line) => str(s, line).split(str(sep, line)))
  builtin("len", 1, ([v], line) => {
    if (Array.isArray(v)) return v.length
    if (typeof v === "string") return [...v].length
    if (v && typeof v === "object") return Object.keys(v).length
    return fail(line, "Cannot measure length", "Pass a list, string or object")
  })
  builtin("push", 2, ([list, v], line) => {
    if (!Array.isArray(list)) fail(line, "Expected list", "Use push(list, value)")
    list.push(v)
    return null
  })
  scope.define("range", (args, line) => {
    if (args.length !== 2 && args.length !== 3)
      fail(line, "Invalid range arguments", "Use range(start, end) or range(start, end, step)")
    const [a, b, step = 1] = args
    if (typeof step !== "number" || !Number.isSafeInteger(step) || step < 1)
      fail(line, "Invalid range step", "Use a positive integer step")
    const start = num(a, line), end = num(b, line)
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end - start > 1_000_000)
      fail(line, "Invalid range", "Use safe integers spanning at most 1000000 elements")
    return Array.from({ length: Math.ceil((end - start) / step) }, (_, i) => start + i * step)
  }, 0)
  return scope
}

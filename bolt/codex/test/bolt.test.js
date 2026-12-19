import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { run, BoltError } from "../src/bolt.ts"

function cli(...args) {
  return spawnSync("./bolt", args, { encoding: "utf8" })
}

const fizzbuzz = Array.from({ length: 100 }, (_, i) => {
  const n = i + 1
  return n % 15 === 0 ? "FizzBuzz" : n % 5 === 0 ? "Buzz" : n % 3 === 0 ? "Fizz" : n
})
const examples = {
  fizzbuzz: fizzbuzz.join("\n"),
  fibonacci: "55",
  "word-count": '{"one":1,"fish":4,"two":1,"red":1,"blue":1}',
  json: '{"name":"Bolt","items":[1,true,null]}',
  counter: "1\n2\n1",
  sum: "17",
  primes: "[2,3,5,7,11,13,17,19,23,29]",
  filter: "[7,12]"
}
for (const [name, expected] of Object.entries(examples)) {
  test(name, () => {
    const result = cli("run", "examples/" + name + ".bolt")
    assert.equal(result.stderr, "")
    assert.equal(result.status, 0)
    assert.equal(result.stdout, expected + "\n")
  })
}

function output(source) {
  const out = []
  run(source, value => out.push(value))
  return out
}

test("precedence, associativity and short circuit", () => {
  assert.deepEqual(output('print([10 - 2 * 3 - 1, -(2 + 3), true || missing, false && missing])'), ["[3,-5,true,false]"])
})
test("loop captures and block shadowing", () => {
  assert.deepEqual(output(`x := 9
fs := []
for x in range(1, 4) { push(fs, fn() { x }) }
print([fs[0](), fs[2](), x])`), ["[1,3,9]"])
})
test("object keys are data", () => {
  assert.deepEqual(output('o := {}\nprint(o["constructor"])\no["__proto__"] = 3\nprint(o)'), ["null", '{"__proto__":3}'])
})
test("syntax errors precede side effects", () => {
  const out = []
  assert.throws(() => run("print(1)\nprint(2", x => out.push(x)), BoltError)
  assert.deepEqual(out, [])
})

for (const [source, line, cause] of [
  ["# comment\nx := @", 2, /character/],
  ['print("abc)', 1, /Unclosed/],
  ["x := 1\nx := 2", 2, /already/],
  ["x = 1", 1, /Unknown/],
  ["print(1 / 0)", 1, /zero/],
  ["if 1 { 2 }", 1, /boolean/],
  ["print([1][1])", 1, /index/],
  ['parse("oops")', 1, /JSON/],
  ["print()", 1, /arguments/],
  ["f := fn() {\n f()\n}\nf()", 2, /depth/],
  ["x := []\npush(x,x)\nprint(x)", 3, /encode/],
  ["range(0,5,0)", 1, /step/],
  ["if true {\n print(3)", 2, /Expected }/]
]) {
  test("diagnostic " + source, () => {
    assert.throws(() => output(source), e =>
      e instanceof BoltError && e.line === line && cause.test(e.cause) && e.fix.length > 0)
  })
}

test("CLI emits one JSON diagnostic on stderr", () => {
  for (const args of [[], ["run", "missing.bolt"], ["run", "test/divide.bolt"]]) {
    const result = cli(...args)
    assert.equal(result.status, 1)
    assert.equal(result.stdout, "")
    const error = JSON.parse(result.stderr)
    assert.deepEqual(Object.keys(error), ["line", "cause", "fix"])
    assert.equal(error.line, args[1] === "test/divide.bolt" ? 2 : 0)
    assert.ok(error.cause && error.fix)
  }
})

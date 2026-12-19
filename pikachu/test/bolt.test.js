import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { run } from "../dist/language.js"

function cli(...args) {
  return spawnSync(process.execPath, ["dist/cli.js", ...args], { encoding: "utf8" })
}

const expected = {
  counter: [1, 11, 2],
  fibonacci: [0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55],
  fizzbuzz: Array.from({ length: 100 }, (_, i) => {
    const n = i + 1
    return (n % 3 ? "" : "Fizz") + (n % 5 ? "" : "Buzz") || n
  }),
  json: ['{"id":7,"items":[true,null,"bolt"]}'],
  primes: [2, 3, 5, 7, 11, 13, 17, 19, 23, 29],
  sort: ["[1,1,3,4,5]"],
  totals: ['{"east":10,"west":14}'],
  "word-count": ['{"red":3,"blue":2,"green":1}']
}

test("every example has an output fixture", () => {
  assert.deepEqual(readdirSync("examples").filter(f => f.endsWith(".bolt")).sort(),
    Object.keys(expected).map(k => `${k}.bolt`).sort())
})
for (const [name, lines] of Object.entries(expected)) {
  test(`run ${name}`, () => {
    const result = cli("run", `examples/${name}.bolt`)
    assert.equal(result.status, 0, result.stderr)
    assert.equal(result.stderr, "")
    assert.equal(result.stdout, lines.join("\n") + "\n")
  })
}

function check(source, ...expected) {
  const lines = []
  run(source, line => lines.push(line))
  assert.deepEqual(lines, expected)
}

test("precedence, associativity, short circuit and comments", () => {
  check(`print(10 - 2 * 3 - 1) # three
print(-2 * (1 + 3))
print(false && missing || !false)
print(true || 1 / 0 == 0)`, "3", "-8", "true", "true")
})

test("escaped JSON, absent keys, and prototype names", () => {
  check(String.raw`obj := parse("{\"a\":\"#\"}")
print(obj["constructor"])
obj["__proto__"] = 9
print(json(obj))`, "null", '{"a":"#","__proto__":9}')
})

test("closures use lexical scopes and capture each iteration separately", () => {
  check(`fs := [null, null]
for i in range(0, 2) { fs[i] = fn() { return i } }
i := 42
print(fs[0]())
print(fs[1]())`, "0", "1")
})

test("CLI reports structured errors without stack traces", t => {
  const dir = mkdtempSync(join(tmpdir(), "bolt-"))
  const file = join(dir, "bad.bolt")
  t.after(() => rmSync(dir, { recursive: true }))
  function diagnostic(result, line, cause) {
    assert.equal(result.status, 1)
    assert.equal(result.stdout, "")
    const error = JSON.parse(result.stderr)
    assert.equal(error.line, line)
    assert.match(error.cause, cause)
    assert.match(error.fix, /\S/)
  }
  diagnostic(cli(), 0, /arguments/)
  diagnostic(cli("run", file), 0, /Cannot read/)
  for (const [source, cause, line = 2] of [
    ["print(1)\nprint(2", /Expected/],
    ['# comment\ns := "oops', /Unclosed/],
    ["a := 1\na := 2", /already defined/],
    ["\nx = 2", /Unknown name/],
    ["\nprint(1 / 0)", /zero/],
    ['\nparse("oops")', /Invalid JSON/],
    ["\nif 1 {}", /boolean/],
    ["\nprint([1][1])", /index/],
    ["f := fn(x) { return x }\nf()", /argument count/],
    ["\nreturn 1", /outside/],
    ["f := fn() { return f() }\nf()", /depth/, 1]
  ]) {
    writeFileSync(file, source)
    diagnostic(cli("run", file), line, cause)
  }
})

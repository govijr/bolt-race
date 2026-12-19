#!/usr/bin/env node
import { readFileSync } from "node:fs"
import { run } from "./language.js"
import { Diagnostic, fail } from "./runtime.js"

try {
  const [command, file, ...extra] = process.argv.slice(2)
  if (command !== "run" || !file || extra.length)
    fail(0, "Invalid arguments", "Use bolt run file.bolt")
  let source: string
  try {
    source = readFileSync(file, "utf8")
  } catch {
    fail(0, `Cannot read ${file}`, "Check the path and read permissions")
  }
  run(source, console.log)
} catch (error) {
  const diagnostic = error instanceof Diagnostic ? error :
    new Diagnostic(0, "Interpreter limit reached", "Reduce nesting, recursion or data size")
  console.error(JSON.stringify(diagnostic))
  process.exitCode = 1
}

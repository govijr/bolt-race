# bolt race: Pikachu vs Codex

Two coding agent harnesses, same model (gpt-6.3-astra, medium effort), same prompt, one run each:

> Build bolt, a small programming language designed for AI agents to write, inspired by zerolang's
> (https://github.com/vercel-labs/zerolang) idea that languages should be designed for agents.
>
> An interpreter in TypeScript, run with bolt run file.bolt
> Errors as JSON with the line, the cause and a suggested fix
> One obvious way to do each thing, and syntax that costs few tokens
> It must run these 8 programs: examples/*.bolt (FizzBuzz, fibonacci, word count, JSON round trip, a closure counter, ...)
> Include a test suite and a one-page README

| | [Pikachu](https://github.com/govijr/Pikachu) | Codex 0.178.0 |
|---|---|---|
| Cost | **$0.49** | $0.70 |
| Input tokens | **100K** | 464K |
| Output tokens | 8.5K | 8.5K |
| Model requests | **13** | ~17 |
| Time | ~3m52s | **3m24s** |
| Own tests | 13/13 pass | 26/26 pass |

Cost uses $8 per million uncached input tokens, $0.40 cached and $40 output.

## What's here

- [`pikachu/`](pikachu/): what Pikachu built. `npm ci && npm test`, then `node dist/cli.js run examples/fizzbuzz.bolt`.
- [`codex/`](codex/): what Codex built. Needs Node 22.18+. `npm test`, then `./bolt run examples/fizzbuzz.bolt`.
- [`logs/`](logs/): both sessions, with every request, tool call and token count.
  - `pikachu-session.jsonl` and `pikachu-usage.jsonl` (per request usage)
  - `codex-rollout.jsonl`, with Codex's system and developer instructions, account ids, environment context
    and text from an unrelated terminal tool's docs removed. Prompt, tool calls, outputs and token counts are intact.
  - Home folder paths read `~` and the username reads `user`.

## Quality check

Both languages caught the same 15 broken programs (undefined name, division by zero, unclosed string, missing
brace, wrong argument count, runaway recursion, invalid JSON, ...) with the right line and a JSON
`{line, cause, fix}`. Each has one gap: Pikachu's bolt can't grow a list (no `push`), Codex's bolt can't loop
over an object's keys or turn a number into a string (no `keys` or `str`).

The prompt let each agent pick its last examples, so six of the eight programs match.

One task and one run each, so treat it as a demo, not a benchmark.

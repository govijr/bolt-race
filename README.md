# Harness races

Head-to-head runs of [Pikachu](https://github.com/govijr/Pikachu) against other coding agent harnesses, same model and same prompt.

- [`bolt/`](bolt/): build "bolt", a programming language designed for AI agents. Pikachu vs Codex.
- [`tb-race/`](tb-race/): five Terminal-Bench tasks back to back. Pikachu vs fx: both 5/5, Pikachu 81 s and $0.17, fx 113 s and $0.22.
- [`tb-scheme/`](tb-scheme/): one hard Terminal-Bench task, writing a Scheme interpreter in Scheme that can run itself. Pikachu vs fx: both 63/63, Pikachu ~101 s and $0.26, fx 187 s and $0.44.

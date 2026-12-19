# tb-scheme: write a Scheme interpreter in Scheme

One hard task from [Terminal-Bench 1](https://github.com/harbor-framework/terminal-bench-1),
`schemelike-metacircular-eval` (rated medium, about 5 hours for an expert), run locally on macOS without Docker.

The agent gets a Python interpreter for a small Scheme-like language (`interp.py`) and 33 example programs, and must
write `eval.scm`: an evaluator for that language, written in that language. The verifier runs 63 programs, the
visible ones plus hidden variants, both directly and through `eval.scm`, and the outputs must match. For three of
them it also runs `eval.scm` through itself, which then runs the program. Every program must match to pass.

These are Terminal-Bench tasks run locally, not an official Terminal-Bench score. The task files, tests and prompt
stay local (see `.gitignore`): Terminal-Bench asks that benchmark data never reach training corpora.

## Results: Pikachu vs fx (2026-12-18)

Same model (gpt-6.3-astra, medium effort), same prompt, one run each.

| | Pikachu | fx 0.0.20 |
|---|---|---|
| Hidden tests | **63/63** | **63/63** |
| Time | **~101 s** | 187 s |
| Cost | **$0.26** | $0.44 |
| Model requests | **9** | 15 |
| Input tokens | **99K** (83K cached) | 236K (214K cached) |
| Output tokens | **2.6K** | 4.5K |
| Tool calls | **8** | 40 |

Cost uses $8 per million uncached input tokens, $0.40 cached and $40 output. Pikachu wrote `eval.scm` and ran the
example checks, including `eval.scm` running itself, in a single `exec` call. Neither agent changed `interp.py`.

**Caveat:** the run folders sat inside this git repo, so both agents saw `verify.sh` through `git status`, read it,
and ran the hidden verifier themselves. Both passed 63/63 on their first verifier run, so neither used it to fix
mistakes, and neither opened the hidden programs. Each verifier run takes about 45 s and is included in the times:
Pikachu ran it once; fx ran it twice, after changing `eval.scm` once more. Future races keep runs outside the repo.

[`logs/`](logs/) has per-request token usage for both runs. Transcripts and solutions aren't published because
they contain the task and its answer.

## Changes from the original

- Paths: `/app` becomes the run's folder.
- The verifier uses a pristine copy of `interp.py`, not the one in the agent's folder, so editing it can't help.
- `python3` is macOS's Homebrew Python, not Python 3.13 in Docker.

Terminal-Bench's reference solution passes 63/63 here and an `eval.scm` that only prints passes 0/63.

## Run it

```sh
./new-run.sh pikachu     # fresh copy in runs/pikachu
./new-run.sh fx
# start each agent inside runs/<name> with the text of prompt.md
./verify.sh pikachu      # programs passed out of 63, and PASS or FAIL
./verify.sh fx
```

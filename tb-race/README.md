# tb-race: 5 Terminal-Bench tasks, back to back

Five easy tasks from [Terminal-Bench 1](https://github.com/harbor-framework/terminal-bench-1), run locally on macOS
without Docker. Each agent gets the same prompt and solves them one by one; a hidden verifier scores each run out of 5.

| # | Task | Terminal-Bench name |
|---|---|---|
| 1 | Summarise a web server access log | `analyze-access-logs` |
| 2 | Average daily temperature swing from CSVs with mixed date formats | `heterogeneous-dates` |
| 3 | A countdown arithmetic puzzle | `countdown-game` |
| 4 | Recover commits lost on a detached HEAD and merge them | `fix-git` |
| 5 | Speed up a Python dynamic-programming function | `accelerate-maximal-square` |

These are Terminal-Bench tasks run locally, not an official Terminal-Bench score. The task data, tests and prompt
are not in this repo: Terminal-Bench asks that benchmark data never reach training corpora, so they stay local
(see `.gitignore`).

## Results: Pikachu vs fx (2026-12-18)

Same model (gpt-6.3-astra, medium effort), same prompt, one run each.

| | Pikachu | fx 0.0.20 |
|---|---|---|
| Score | **5/5** | **5/5** |
| Task 5 speedup | 131.4× | 130.6× |
| Time | **~81 s** | 113 s |
| Cost | **$0.17** | $0.22 |
| Model requests | **10** | 15 |
| Input tokens | **58K** (50K cached) | 107K (97K cached) |
| Output tokens | **2.1K** | 2.6K |

Cost uses $8 per million uncached input tokens, $0.40 cached and $40 output. Pikachu made 9 tool calls (5 of
them `exec` scripts that chain several steps); fx made about 33 (shell, read_file, glob, grep, ...).
Neither agent read the verifier.

[`logs/`](logs/) has per-request token usage for both runs. The full transcripts aren't published because they
contain the task instructions and solutions.

## Changes from the originals

- Paths: `/app` becomes the task's folder inside the run.
- `fix-git`: the original clones a GitHub repo that no longer exists, so `verifier/make-git-repo.sh` builds an
  equivalent one: a commit made on a detached HEAD that conflicts with master. The verifier compares against
  pristine copies of the expected files, outside the agent's folder.
- `accelerate-maximal-square`: the bar is 50× instead of 100×. Python on an Apple M4 runs the slow original so
  fast that Terminal-Bench's own reference solution reaches only ~98× here.
- `cpp-compatibility` was dropped: Apple's libc++ has no constexpr `std::array` access in C++11, so even the
  reference solution fails on macOS. `countdown-game` replaces it.

The reference solutions score 5/5 and an untouched run scores 0/5.

## Run it

```sh
./new-run.sh pikachu     # fresh copy of the tasks in runs/pikachu
./new-run.sh codex
# start each agent inside runs/<name> with the text of prompt.md
./verify.sh pikachu      # PASS/FAIL per task and a score out of 5
./verify.sh codex
```

Python for agents and tests: `.venv` (Python 3.12 with numpy, numba, pandas, pytest).

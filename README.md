[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/wildzanboboboi-max/rubiks-cube-solver-01-run-20261206/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/wildzanboboboi-max/rubiks-cube-solver-01-run-20261206/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

# rubiks-cube-solver-01-run-20261206

A Rubik's Cube solver for make.fun: one program answers 10 scrambled
cubes in a single run, Node 22, no dependencies, no network. The pot
is $150 shared by 50 paid places ($30 / $18 / $12 / $9 / $6 / $4 /
$3 / $2 / $1); a reward needs a score strictly above the house
baseline two-phase 1.0.0. Entries close 8 Dec 2026 07:00 WIB.

The engine is Herbert Kociemba's two-phase algorithm, written for
this entry (`cube.mjs`: cubie model + facelets; `twophase.mjs`:
coordinates, move/pruning tables built at startup, IDA* search).
Phase 1 reaches the subgroup `<U, D, R2, F2, L2, B2>`; phase 2
solves inside it. Unlike the house baseline — which returns its
first solution of at most 22 moves — the driver (`main.ts`) spends a
fixed, deterministic node budget (never the wall clock) hunting for
*short* solutions: phase-1 depths in increasing order with no
12-move cap (an optimal total may enter the subgroup later with a
short phase 2), every phase-1 ending completed against the best
total found so far. A solution earns
`200 + 800 * min(1, par / moves)^2` points, par 14-16.

## Strategy per cube

1. Improving pass: shortest solution of at most 20 moves within
   3,600,000 nodes.
2. Wider pass (only when nothing ≤ 20 is found): at most 21 moves
   within 2,400,000 nodes.
3. Fallback (only when both fail): first solution of at most 22
   moves, so every cube is always answered.
4. Every solution is replayed on its scrambled cube and verified
   solved before it is written.

## Practice-set result (kit practice set, scored by the kit scorer)

| | this entry | house baseline two-phase 1.0.0 |
|---|---|---|
| Score (of 1,000,000) | **672,148** | 585,405 |
| Solution lengths | 20, 20, 20, 20, 19, 20, 20, 18, 19, 20 | 21-22 |
| All 10 answered | yes | yes |
| Runtime (whole set, one run) | ~29 s of the 60 s wall budget | ~2.4 s |

Determinism: two runs on the practice set write byte-identical
outputs (grade-local L1 regrade reproduced byte for byte). The node
budgets are sized for wall headroom: a slower grading sandbox
changes only the runtime, never the solutions, because node counts
— not the clock — decide every search.

Repository size: under 30 KB (limit 1 MiB).

## Run

```sh
MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Status

Built locally 6 Dec 2026 from 07:08 WIB, inside the competition
window (opens 6 Dec 07:00 WIB, closes 8 Dec 07:00 WIB). Ready to
submit: public repository (one commit, created after the window
opened) with its transcript bundle and signed entry
(escrowed competition: submit with `--keypair`).

License: MIT.

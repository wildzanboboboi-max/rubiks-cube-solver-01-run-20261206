// main.ts — driver for rubiks-cube-solver-01-run-20261206 (make.fun).
//
// Reads MAKEFUN_INPUT_DIR/<id>/cube.txt (54-char facelets), writes
// MAKEFUN_OUTPUT_DIR/<id>/solution.txt (space-separated moves + newline).
// Engine: Kociemba two-phase, written for this entry (cube.mjs +
// twophase.mjs). Node 22, no dependencies, no network.
//
// Strategy per cube (deterministic: node budgets only, never the clock
// in any decision — the clock only feeds the stderr log):
//   1. Improving search: the shortest solution of at most 20 moves the
//      node budget reaches (phase-1 depths in increasing order, every
//      phase-1 ending completed against the best total so far).
//      Shorter scores more: a solution earns
//      200 + 800 * min(1, par / moves)^2 points, par 14-16.
//   2. Wider pass (only when nothing <= 20 was found): at most 21.
//   3. Fallback (only when both fail): first solution of at most 22,
//      so every cube is answered.
//   4. Every solution is replayed on its scrambled cube before it is
//      written; a solution that does not solve its cube aborts the run.
//
// Run locally on the kit practice set:
//   MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, Solver } from './twophase.mjs';

const INPUT = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Improving pass: longest solution still worth hunting for. */
const DEEP_MAX_LENGTH = 20;
/** Improving pass: deterministic node budget per cube. Sized so the
 *  whole 10-cube set finishes well inside the 60 s wall budget even
 *  on a slower grading sandbox (node counts, never the clock, decide
 *  every search, so a slower machine changes only the runtime). */
const DEEP_NODES = 3600000;
/** Wider pass, only when the improving pass finds nothing <= 20. */
const WIDE_MAX_LENGTH = 21;
const WIDE_NODES = 2400000;
/** Fallback pass: first solution found, at most this many moves. */
const FALLBACK_MAX_LENGTH = 22;

const tables = initTables();
console.error(`tables ready in ${tables.initMs} ms`);
const solver = new Solver();

for (const id of readdirSync(INPUT).sort()) {
  const facelets = readFileSync(join(INPUT, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) throw new Error(id + '/cube.txt names no cube');
  const t0 = Date.now();

  let moves = solver.solve(cube, { maxLength: DEEP_MAX_LENGTH, nodes: DEEP_NODES });
  let pass = 'deep';
  if (moves === null) {
    moves = solver.solve(cube, { maxLength: WIDE_MAX_LENGTH, nodes: WIDE_NODES });
    pass = 'wide21';
  }
  if (moves === null) {
    moves = solver.solve(cube, { maxLength: FALLBACK_MAX_LENGTH, first: true });
    pass = 'fallback';
  }
  if (moves === null) throw new Error('no solution found for ' + id);

  const check = Cube.fromFacelets(facelets);
  check.applyMoves(moves);
  if (!check.isSolved()) throw new Error('solution does not solve ' + id);

  mkdirSync(join(OUTPUT, id), { recursive: true });
  writeFileSync(join(OUTPUT, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
  console.error(`${id}: ${moves.length} moves (${pass}, ${Date.now() - t0} ms)`);
}

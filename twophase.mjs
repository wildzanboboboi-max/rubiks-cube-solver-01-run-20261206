// twophase.mjs — Kociemba two-phase search for
// rubiks-cube-solver-01-run-20261206 (make.fun), written for this entry.
//
// Phase 1 reaches the subgroup H = <U, D, R2, F2, L2, B2>: corner twist
// 0, edge flip 0, slice edges (FR, FL, BL, BR) in the slice positions.
// Phase 2 solves inside H with its 10 moves.
//
// Coordinates (all move/pruning tables are built at startup from the
// cubie model in cube.mjs; nothing is shipped as data):
//   twist      0..2186   co[0..6] in base 3
//   flip       0..2047   eo[0..10] in base 2
//   slicePos   0..494    positions of the 4 slice edges (0 = in slice)
//   cornerPerm 0..40319  Lehmer rank of cp
//   edgePerm   0..40319  Lehmer rank of ep[0..7] (the U/D edges)
//   slicePerm  0..23     Lehmer rank of ep[8..11] - 8
// Pruning tables (BFS distances): sliceTwist, sliceFlip over the 18
// phase-1 moves; sliceCorner, sliceEdge over the 10 phase-2 moves.
//
// Search (deterministic: node budgets only, never the wall clock):
// phase-1 depths are tried in increasing order; every phase-1 solution
// at that depth is completed by a phase-2 IDA* bounded by the best
// total found so far, so the result is the shortest solution the node
// budget reaches — not merely the first one. Adjacent same-face moves
// at the phase junction are merged afterwards.

import { BASIC, Cube } from './cube.mjs';

// ---------- combinatorics ----------

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

function permRank(p) {
  let rank = 0;
  const n = p.length;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (p[j] < p[i]) smaller++;
    rank += smaller * FACT[n - 1 - i];
  }
  return rank;
}

function permUnrank(rank, n) {
  const avail = [];
  for (let i = 0; i < n; i++) avail.push(i);
  const p = new Array(n);
  for (let i = 0; i < n; i++) {
    const k = (rank / FACT[n - 1 - i]) | 0;
    rank -= k * FACT[n - 1 - i];
    p[i] = avail.splice(k, 1)[0];
  }
  return p;
}

// ---------- coordinate encode / decode ----------

export function twistOf(co) {
  let t = 0;
  for (let i = 0; i < 7; i++) t = t * 3 + co[i];
  return t;
}

function twistToCo(t) {
  const co = new Array(8).fill(0);
  let sum = 0;
  for (let i = 6; i >= 0; i--) { co[i] = t % 3; sum += co[i]; t = (t / 3) | 0; }
  co[7] = (3 - (sum % 3)) % 3;
  return co;
}

export function flipOf(eo) {
  let f = 0;
  for (let i = 0; i < 11; i++) f = f * 2 + eo[i];
  return f;
}

function flipToEo(f) {
  const eo = new Array(12).fill(0);
  let sum = 0;
  for (let i = 10; i >= 0; i--) { eo[i] = f % 2; sum += eo[i]; f = (f / 2) | 0; }
  eo[11] = sum % 2;
  return eo;
}

// Slice positions: all 4-subsets of 0..11, indexed so {8,9,10,11} is 0.
const SLICE_SETS = [];
const SLICE_INDEX = new Map();
{
  const sets = [];
  for (let a = 0; a < 12; a++)
    for (let b = a + 1; b < 12; b++)
      for (let c = b + 1; c < 12; c++)
        for (let d = c + 1; d < 12; d++) sets.push([a, b, c, d]);
  sets.sort((x, y) => {
    const gx = x[0] === 8 ? 0 : 1;
    const gy = y[0] === 8 ? 0 : 1;
    if (gx !== gy) return gx - gy;
    for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] - y[i];
    return 0;
  });
  for (let i = 0; i < sets.length; i++) {
    SLICE_SETS.push(sets[i]);
    SLICE_INDEX.set(sets[i].join(','), i);
  }
}

export function slicePosOf(ep) {
  const pos = [];
  for (let i = 0; i < 12; i++) if (ep[i] >= 8) pos.push(i);
  return SLICE_INDEX.get(pos.join(','));
}

export function cornerPermOf(cp) {
  return permRank(cp);
}

export function edgePermOf(ep) {
  return permRank(ep.slice(0, 8));
}

export function slicePermOf(ep) {
  return permRank(ep.slice(8, 12).map((v) => v - 8));
}

// ---------- tables ----------

// Phase-2 moves as global move numbers: U, U2, U', D, D2, D', R2, F2, L2, B2.
export const PHASE2_MOVES = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];

const OPPOSITE = [3, 4, 5, 0, 1, 2]; // U<->D, R<->L, F<->B

let T = null;

function buildTables() {
  const t0 = Date.now();

  // Position permutation of each global move: an edge cubie at position
  // p moves to posPerm[m][p] (from ep'[to] = ep[from]).
  const posPerm = [];
  for (let m = 0; m < 18; m++) {
    const face = BASIC[(m / 3) | 0];
    const reps = (m % 3) + 1;
    let perm = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    for (let k = 0; k < reps; k++) {
      const next = new Array(12);
      for (let to = 0; to < 12; to++) next[perm[to]] = 0; // placeholder, replaced below
      // cubie at position p sits at position q with face.ep[q] === p after one turn
      const inv = new Array(12);
      for (let to = 0; to < 12; to++) inv[face.ep[to]] = to;
      for (let p = 0; p < 12; p++) next[p] = inv[perm[p]];
      perm = next;
    }
    posPerm.push(perm);
  }

  // twistMove / flipMove via representative orientation arrays.
  const twistMove = new Int32Array(2187 * 18);
  for (let t = 0; t < 2187; t++) {
    const co = twistToCo(t);
    for (let m = 0; m < 18; m++) {
      const cube = new Cube();
      cube.co = co.slice();
      cube.turn(m);
      twistMove[t * 18 + m] = twistOf(cube.co);
    }
  }
  const flipMove = new Int32Array(2048 * 18);
  for (let f = 0; f < 2048; f++) {
    const eo = flipToEo(f);
    for (let m = 0; m < 18; m++) {
      const cube = new Cube();
      cube.eo = eo.slice();
      cube.turn(m);
      flipMove[f * 18 + m] = flipOf(cube.eo);
    }
  }
  const sliceMove = new Int32Array(495 * 18);
  for (let s = 0; s < 495; s++) {
    const set = SLICE_SETS[s];
    for (let m = 0; m < 18; m++) {
      const moved = set.map((p) => posPerm[m][p]).sort((a, b) => a - b);
      sliceMove[s * 18 + m] = SLICE_INDEX.get(moved.join(','));
    }
  }

  // Phase-2 coordinate moves.
  const cornerMove = new Int32Array(40320 * 10);
  for (let c = 0; c < 40320; c++) {
    const cp = permUnrank(c, 8);
    for (let i = 0; i < 10; i++) {
      const cube = new Cube();
      cube.cp = cp.slice();
      cube.turn(PHASE2_MOVES[i]);
      cornerMove[c * 10 + i] = cornerPermOf(cube.cp);
    }
  }
  const edgeMove = new Int32Array(40320 * 10);
  for (let e = 0; e < 40320; e++) {
    const head = permUnrank(e, 8);
    for (let i = 0; i < 10; i++) {
      const cube = new Cube();
      cube.ep = [...head, 8, 9, 10, 11];
      cube.turn(PHASE2_MOVES[i]);
      edgeMove[e * 10 + i] = edgePermOf(cube.ep);
    }
  }
  const slicePermMove = new Int32Array(24 * 10);
  for (let s = 0; s < 24; s++) {
    const tail = permUnrank(s, 4).map((v) => v + 8);
    for (let i = 0; i < 10; i++) {
      const cube = new Cube();
      cube.ep = [0, 1, 2, 3, 4, 5, 6, 7, ...tail];
      cube.turn(PHASE2_MOVES[i]);
      slicePermMove[s * 10 + i] = slicePermOf(cube.ep);
    }
  }

  // Pruning tables by BFS from the goal coordinate pair.
  function bfsPrune(sizeA, sizeB, moveA, moveB, nMoves, strideA) {
    const dist = new Int8Array(sizeA * sizeB).fill(-1);
    dist[0] = 0;
    let frontier = [0];
    let depth = 0;
    while (frontier.length > 0) {
      depth++;
      const next = [];
      for (const idx of frontier) {
        const a = (idx / sizeB) | 0;
        const b = idx % sizeB;
        for (let m = 0; m < nMoves; m++) {
          const na = moveA[a * strideA + m];
          const nb = moveB[b * strideA + m];
          const nidx = na * sizeB + nb;
          if (dist[nidx] === -1) {
            dist[nidx] = depth;
            next.push(nidx);
          }
        }
      }
      frontier = next;
    }
    return dist;
  }

  const sliceTwistPrun = bfsPrune(2187, 495, twistMove, sliceMove, 18, 18);
  const sliceFlipPrun = bfsPrune(2048, 495, flipMove, sliceMove, 18, 18);
  const sliceCornerPrun = bfsPrune(40320, 24, cornerMove, slicePermMove, 10, 10);
  const sliceEdgePrun = bfsPrune(40320, 24, edgeMove, slicePermMove, 10, 10);

  return {
    twistMove, flipMove, sliceMove, cornerMove, edgeMove, slicePermMove,
    sliceTwistPrun, sliceFlipPrun, sliceCornerPrun, sliceEdgePrun,
    initMs: Date.now() - t0,
  };
}

export function initTables() {
  if (T === null) T = buildTables();
  return T;
}

// ---------- search ----------

class BudgetAbort extends Error {}

function mergeAdjacent(moves) {
  const out = moves.slice();
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i + 1 < out.length; i++) {
      const a = out[i];
      const b = out[i + 1];
      if (((a / 3) | 0) !== ((b / 3) | 0)) continue;
      const quarters = ((a % 3) + 1 + (b % 3) + 1) % 4;
      if (quarters === 0) out.splice(i, 2);
      else out[i] = ((a / 3) | 0) * 3 + (quarters - 1), out.splice(i + 1, 1);
      changed = true;
      break;
    }
  }
  return out;
}

export class Solver {
  constructor() {
    this.tables = initTables();
    this.nodes = 0;
    this.budget = Infinity;
    // Per-depth candidate scratch for dfsPhase1 (remaining = 1..24).
    this._candM = [];
    this._candT = [];
    this._candF = [];
    this._candS = [];
    this._candL = [];
    for (let d = 0; d <= 24; d++) {
      this._candM.push(new Int32Array(18));
      this._candT.push(new Int32Array(18));
      this._candF.push(new Int32Array(18));
      this._candS.push(new Int32Array(18));
      this._candL.push(new Int32Array(18));
    }
  }

  countNode() {
    this.nodes++;
    if (this.nodes > this.budget) throw new BudgetAbort();
  }

  phase1LB(twist, flip, slice) {
    const t = this.tables;
    const a = t.sliceTwistPrun[twist * 495 + slice];
    const b = t.sliceFlipPrun[flip * 495 + slice];
    return a > b ? a : b;
  }

  phase2LB(corner, edge, slicePerm) {
    const t = this.tables;
    const a = t.sliceCornerPrun[corner * 24 + slicePerm];
    const b = t.sliceEdgePrun[edge * 24 + slicePerm];
    return a > b ? a : b;
  }

  /** Phase-2 IDA*: shortest completion of at most maxDepth, or null. */
  searchPhase2(corner, edge, slicePerm, maxDepth) {
    const lb = this.phase2LB(corner, edge, slicePerm);
    for (let depth = lb; depth <= maxDepth; depth++) {
      const found = this.dfsPhase2(corner, edge, slicePerm, depth, -1, [], lb);
      if (found !== null) return found;
    }
    return null;
  }

  dfsPhase2(corner, edge, slicePerm, remaining, prevFace, acc, lb) {
    this.countNode();
    if (remaining === 0) {
      return corner === 0 && edge === 0 && slicePerm === 0 ? acc.slice() : null;
    }
    if (lb > remaining) return null;
    const t = this.tables;
    for (let i = 0; i < 10; i++) {
      const m = PHASE2_MOVES[i];
      const face = (m / 3) | 0;
      if (face === prevFace) continue;
      if (prevFace >= 0 && OPPOSITE[face] === prevFace && face < prevFace) continue;
      const nc = t.cornerMove[corner * 10 + i];
      const ne = t.edgeMove[edge * 10 + i];
      const ns = t.slicePermMove[slicePerm * 10 + i];
      const nlb = this.phase2LB(nc, ne, ns);
      if (nlb > remaining - 1) continue;
      acc.push(m);
      const found = this.dfsPhase2(nc, ne, ns, remaining - 1, face, acc, nlb);
      if (found !== null) return found;
      acc.pop();
    }
    return null;
  }

  /**
   * Enumerates phase-1 solutions of exactly `depth` moves; each goal
   * reached is handed to `onGoal(moves)` which may return true to stop.
   */
  dfsPhase1(twist, flip, slice, remaining, prevFace, acc, onGoal, lb) {
    this.countNode();
    if (remaining === 0) {
      if (twist === 0 && flip === 0 && slice === 0) return onGoal(acc.slice());
      return false;
    }
    if (lb > remaining) return false;
    const t = this.tables;
    // Order candidates by the pruning bound they leave (bucketed by
    // bound, no per-node sort): promising phase-1 endings (cheap
    // phase 2) complete first and tighten the total bound early.
    const candM = this._candM[remaining];
    const candT = this._candT[remaining];
    const candF = this._candF[remaining];
    const candS = this._candS[remaining];
    const candL = this._candL[remaining];
    let nCand = 0;
    for (let m = 0; m < 18; m++) {
      const face = (m / 3) | 0;
      if (face === prevFace) continue;
      if (prevFace >= 0 && OPPOSITE[face] === prevFace && face < prevFace) continue;
      const nt = t.twistMove[twist * 18 + m];
      const nf = t.flipMove[flip * 18 + m];
      const ns = t.sliceMove[slice * 18 + m];
      const nlb = this.phase1LB(nt, nf, ns);
      if (nlb > remaining - 1) continue;
      candM[nCand] = m;
      candT[nCand] = nt;
      candF[nCand] = nf;
      candS[nCand] = ns;
      candL[nCand] = nlb;
      nCand++;
    }
    for (let bucket = 0; bucket < remaining; bucket++) {
      for (let i = 0; i < nCand; i++) {
        if (candL[i] !== bucket) continue;
        acc.push(candM[i]);
        const stop = this.dfsPhase1(
          candT[i], candF[i], candS[i], remaining - 1,
          (candM[i] / 3) | 0, acc, onGoal, candL[i],
        );
        if (stop) return true;
        acc.pop();
      }
    }
    return false;
  }

  /**
   * Solves `cube`, returning move numbers. Options:
   *   maxLength — only solutions of at most this many moves count;
   *   nodes     — deterministic node budget for the improving search;
   *   first     — return the first complete solution (fallback mode).
   * Returns null when nothing within maxLength is found.
   */
  solve(cube, { maxLength = 22, nodes = Infinity, first = false } = {}) {
    if (cube.isSolved()) return [];
    this.nodes = 0;
    this.budget = nodes;
    const twist = twistOf(cube.co);
    const flip = flipOf(cube.eo);
    const slice = slicePosOf(cube.ep);
    const lb1 = this.phase1LB(twist, flip, slice);

    let best = null;
    let bestTotal = maxLength + 1;

    const complete = (phase1Moves) => {
      const mid = cube.clone().applyMoves(phase1Moves);
      const corner = cornerPermOf(mid.cp);
      const edge = edgePermOf(mid.ep);
      const slicePerm = slicePermOf(mid.ep);
      const maxD2 = bestTotal - 1 - phase1Moves.length;
      if (maxD2 < 0) return false;
      if (this.phase2LB(corner, edge, slicePerm) > maxD2) return false;
      const phase2 = this.searchPhase2(corner, edge, slicePerm, maxD2);
      if (phase2 === null) return false;
      const merged = mergeAdjacent([...phase1Moves, ...phase2]);
      if (merged.length < bestTotal) {
        best = merged;
        bestTotal = merged.length;
      }
      return first;
    };

    try {
      // Phase-1 depth is not capped at 12 (the max distance to H):
      // an optimal total may enter H later with a short phase 2.
      for (let d1 = lb1; d1 < bestTotal; d1++) {
        const stop = this.dfsPhase1(twist, flip, slice, d1, -1, [], complete, lb1);
        if (stop) break;
      }
    } catch (err) {
      if (!(err instanceof BudgetAbort)) throw err;
    }

    if (best === null && !first) {
      // Budget ran out before any completion: fall back to a plain
      // first-solution search so every cube is answered.
      return this.solve(cube, { maxLength, nodes: Infinity, first: true });
    }
    return best;
  }
}

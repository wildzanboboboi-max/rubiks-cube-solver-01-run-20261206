// cube.mjs — cubie model for rubiks-cube-solver-01-run-20261206 (make.fun).
//
// Written for this entry. The facelet string is Kociemba's: 54 letters,
// faces U, R, F, D, L, B, nine facelets each, row by row as seen from
// outside with U up for R, F, L, B, F at the bottom of U's picture and
// F at the top of D's. Solved:
// UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB
//
// Corners URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB (0..7) and edges
// UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR (0..11). A move is
// face * 3 + power, faces U=0, R=1, F=2, D=3, L=4, B=5 and power
// 0 = quarter clockwise, 1 = half, 2 = quarter counter-clockwise
// (half-turn metric: each counts one move).

export const FACES = 'URFDLB';

const f = (face, n) => 9 * FACES.indexOf(face) + n - 1;

const CORNER_FACELET = [
  [f('U', 9), f('R', 1), f('F', 3)], [f('U', 7), f('F', 1), f('L', 3)],
  [f('U', 1), f('L', 1), f('B', 3)], [f('U', 3), f('B', 1), f('R', 3)],
  [f('D', 3), f('F', 9), f('R', 7)], [f('D', 1), f('L', 9), f('F', 7)],
  [f('D', 7), f('B', 9), f('L', 7)], [f('D', 9), f('R', 9), f('B', 7)],
];
const EDGE_FACELET = [
  [f('U', 6), f('R', 2)], [f('U', 8), f('F', 2)], [f('U', 4), f('L', 2)], [f('U', 2), f('B', 2)],
  [f('D', 6), f('R', 8)], [f('D', 2), f('F', 8)], [f('D', 4), f('L', 8)], [f('D', 8), f('B', 8)],
  [f('F', 6), f('R', 4)], [f('F', 4), f('L', 6)], [f('B', 6), f('L', 4)], [f('B', 4), f('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

// The six clockwise quarter turns as cubie permutations + orientation
// deltas (standard cubie mechanics for the numbering above).
export const BASIC = Object.freeze([
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
]);

export class Cube {
  constructor(o) {
    this.cp = o ? o.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = o ? o.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = o ? o.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = o ? o.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  clone() {
    return new Cube(this);
  }

  cornerMultiply(m) {
    const cp = new Array(8);
    const co = new Array(8);
    for (let to = 0; to < 8; to++) {
      const from = m.cp[to];
      cp[to] = this.cp[from];
      co[to] = (this.co[from] + m.co[to]) % 3;
    }
    this.cp = cp;
    this.co = co;
    return this;
  }

  edgeMultiply(m) {
    const ep = new Array(12);
    const eo = new Array(12);
    for (let to = 0; to < 12; to++) {
      const from = m.ep[to];
      ep[to] = this.ep[from];
      eo[to] = (this.eo[from] + m.eo[to]) % 2;
    }
    this.ep = ep;
    this.eo = eo;
    return this;
  }

  /** Applies move m (face * 3 + power). */
  turn(m) {
    const face = BASIC[(m / 3) | 0];
    for (let k = 0; k <= m % 3; k++) this.cornerMultiply(face).edgeMultiply(face);
    return this;
  }

  applyMoves(moves) {
    for (const m of moves) this.turn(m);
    return this;
  }

  isSolved() {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  toFacelets() {
    const out = new Array(54);
    for (let face = 0; face < 6; face++) out[9 * face + 4] = FACES[face];
    for (let i = 0; i < 8; i++) {
      const cubie = this.cp[i];
      const ori = this.co[i];
      for (let n = 0; n < 3; n++) {
        out[CORNER_FACELET[i][(n + ori) % 3]] = CORNER_COLOR[cubie][n];
      }
    }
    for (let i = 0; i < 12; i++) {
      const cubie = this.ep[i];
      const ori = this.eo[i];
      for (let n = 0; n < 2; n++) {
        out[EDGE_FACELET[i][(n + ori) % 2]] = EDGE_COLOR[cubie][n];
      }
    }
    return out.join('');
  }

  /** Parses a 54-letter facelet string, or returns null when it names no cube. */
  static fromFacelets(s) {
    if (typeof s !== 'string' || s.length !== 54) return null;
    for (const ch of s) if (!FACES.includes(ch)) return null;
    const cube = new Cube();
    const usedC = new Array(8).fill(false);
    for (let i = 0; i < 8; i++) {
      const cols = CORNER_FACELET[i].map((p) => s[p]);
      let found = -1;
      let ori = 0;
      for (let c = 0; c < 8; c++) {
        const want = CORNER_COLOR[c];
        for (let o = 0; o < 3; o++) {
          if (cols[o] === want[0] && cols[(o + 1) % 3] === want[1] && cols[(o + 2) % 3] === want[2]) {
            found = c;
            ori = o;
          }
        }
      }
      if (found < 0 || usedC[found]) return null;
      usedC[found] = true;
      cube.cp[i] = found;
      cube.co[i] = ori;
    }
    const usedE = new Array(12).fill(false);
    for (let i = 0; i < 12; i++) {
      const cols = EDGE_FACELET[i].map((p) => s[p]);
      let found = -1;
      let ori = 0;
      for (let e = 0; e < 12; e++) {
        const want = EDGE_COLOR[e];
        if (cols[0] === want[0] && cols[1] === want[1]) { found = e; ori = 0; }
        if (cols[0] === want[1] && cols[1] === want[0]) { found = e; ori = 1; }
      }
      if (found < 0 || usedE[found]) return null;
      usedE[found] = true;
      cube.ep[i] = found;
      cube.eo[i] = ori;
    }
    if (cube.co.reduce((a, b) => a + b, 0) % 3 !== 0) return null;
    if (cube.eo.reduce((a, b) => a + b, 0) % 2 !== 0) return null;
    return cube;
  }
}

export function moveName(m) {
  return FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];
}

export function inverseMove(m) {
  const power = m % 3;
  return m - power + (power === 1 ? 1 : 2 - power);
}

/** Parses a move string ("U R2 F' ...") to move numbers, or null on a bad token. */
export function parseMoves(text) {
  const trimmed = String(text).trim();
  if (trimmed === '') return [];
  const moves = [];
  for (const tok of trimmed.split(/\s+/)) {
    const face = FACES.indexOf(tok[0]);
    if (face < 0) return null;
    const rest = tok.slice(1);
    if (rest === '') moves.push(face * 3);
    else if (rest === '2') moves.push(face * 3 + 1);
    else if (rest === "'") moves.push(face * 3 + 2);
    else return null;
  }
  return moves;
}

import { initialState, legalMoves, allLegalMoves, applyMove, capturedPiece, inCheck } from './engine.js';

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function matingMoves(state) {
  return allLegalMoves(state, state.turn).filter((m) => {
    const next = applyMove(state, m);
    return allLegalMoves(next, next.turn).length === 0 && inCheck(next.board, next.turn);
  });
}

// Puzzle diario determinista: misma fecha = mismo puzzle en todos los dispositivos.
// Se genera con jugadas pseudoaleatorias sesgadas a capturas/jaques y se acepta
// solo si hay exactamente un mate en 1.
export async function dailyPuzzle(dateStr, onProgress) {
  const rng = mulberry32(hashSeed(dateStr));
  for (let attempt = 0; attempt < 600; attempt++) {
    if (attempt % 5 === 4) {
      if (onProgress) onProgress(attempt);
      await new Promise((r) => setTimeout(r, 0));
    }
    let state = initialState();
    const coords = [];
    const plies = 8 + Math.floor(rng() * 10);
    let ok = true;
    for (let i = 0; i < plies; i++) {
      const moves = allLegalMoves(state, state.turn);
      if (moves.length === 0) { ok = false; break; }
      const tactical = moves.filter((m) => capturedPiece(state, m) || inCheck(applyMove(state, m).board, state.turn));
      const pool = tactical.length > 0 && rng() < 0.65 ? tactical : moves;
      const mv = pool[Math.floor(rng() * pool.length)];
      coords.push({ from: { r: mv.from.r, c: mv.from.c }, to: { r: mv.to.r, c: mv.to.c } });
      state = applyMove(state, mv);
    }
    if (!ok) continue;
    const mates = matingMoves(state);
    if (mates.length === 1) {
      const m = mates[0];
      return {
        date: dateStr,
        coords,
        turn: state.turn,
        solution: { from: { r: m.from.r, c: m.from.c }, to: { r: m.to.r, c: m.to.c } },
      };
    }
  }
  return null;
}
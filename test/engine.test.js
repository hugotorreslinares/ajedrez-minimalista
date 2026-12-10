import assert from 'node:assert';
import { initialState, legalMoves, allLegalMoves, applyMove, inCheck, evaluate, findBestMove, analyzePosition, positionKey, insufficientMaterial } from '../src/engine.js';
import { STUDIES } from '../src/studies.js';
import { GAMES } from '../src/games.js';

function sq(s) { return { r: 8 - Number(s[1]), c: 'abcdefgh'.indexOf(s[0]) }; }
function play(state, from, to) {
  const f = sq(from), t = sq(to);
  const move = legalMoves(state, f.r, f.c).find((m) => m.to.r === t.r && m.to.c === t.c);
  assert(move, 'legal move missing: ' + from + '->' + to);
  return applyMove(state, move);
}

let s = initialState();
assert.strictEqual(allLegalMoves(s, 'w').length, 20, 'white opening moves = 20');

s = play(s, 'f2', 'f3'); s = play(s, 'e7', 'e5'); s = play(s, 'g2', 'g4'); s = play(s, 'd8', 'h4');
assert.strictEqual(inCheck(s.board, 'w'), true);
assert.strictEqual(allLegalMoves(s, 'w').length, 0, 'fools mate terminal');

s = initialState();
s = play(s, 'e2', 'e4'); s = play(s, 'a7', 'a6'); s = play(s, 'e4', 'e5'); s = play(s, 'd7', 'd5');
s = play(s, 'e5', 'd6');
assert.strictEqual(s.board[sq('d5').r][sq('d5').c], null, 'en passant removes pawn');
assert.strictEqual(s.board[sq('d6').r][sq('d6').c].type, 'p');

s = initialState();
s = play(s, 'e2', 'e4'); s = play(s, 'e7', 'e5'); s = play(s, 'g1', 'f3'); s = play(s, 'b8', 'c6');
s = play(s, 'f1', 'c4'); s = play(s, 'f8', 'c5'); s = play(s, 'e1', 'g1');
assert.strictEqual(s.board[sq('g1').r][sq('g1').c].type, 'k');
assert.strictEqual(s.board[sq('f1').r][sq('f1').c].type, 'r');

assert.strictEqual(evaluate(initialState().board), 0, 'initial position balanced');

// Mate de la erudita en 1: debe encontrar Qxf7#
s = initialState();
s = play(s, 'e2', 'e4'); s = play(s, 'e7', 'e5'); s = play(s, 'f1', 'c4'); s = play(s, 'b8', 'c6'); s = play(s, 'd1', 'h5'); s = play(s, 'g8', 'f6');
const mateMove = findBestMove(s, 'normal');
assert(mateMove, 'cpu found a move');
assert.deepStrictEqual(mateMove.to, sq('f7'), 'cpu finds mate in 1');
const mated = applyMove(s, mateMove);
assert.strictEqual(allLegalMoves(mated, 'b').length, 0, 'mate in 1 is terminal');
assert.strictEqual(findBestMove(mated, 'dificil'), null, 'no move when terminal');

const easyMove = findBestMove(s, 'facil');
assert(easyMove && legalMoves(s, easyMove.from.r, easyMove.from.c).some((m) => m.to.r === easyMove.to.r && m.to.c === easyMove.to.c), 'easy returns a legal move');

// Coronación capturando la torre en a8, sin mutar el estado anterior
s = initialState();
s = play(s, 'a2', 'a4'); s = play(s, 'b7', 'b5');
s = play(s, 'a4', 'b5'); s = play(s, 'a7', 'a6');
s = play(s, 'b5', 'b6'); s = play(s, 'a6', 'a5');
s = play(s, 'b6', 'b7'); s = play(s, 'a5', 'a4');
const beforePromo = s;
s = play(s, 'b7', 'a8');
assert.strictEqual(beforePromo.board[sq('b7').r][sq('b7').c].type, 'p', 'previous state keeps its pawn');
assert.strictEqual(s.board[sq('a8').r][sq('a8').c].type, 'q', 'promotion to queen');
assert.strictEqual(s.board[sq('a8').r][sq('a8').c].color, 'w');

const initialAnalysis = analyzePosition(initialState());
assert(Math.abs(initialAnalysis.score) < 80, 'initial analysis near equal');
assert(initialAnalysis.bestMove, 'initial analysis has a move');

s = initialState();
s = play(s, 'e2', 'e4'); s = play(s, 'e7', 'e5'); s = play(s, 'f1', 'c4'); s = play(s, 'b8', 'c6'); s = play(s, 'd1', 'h5'); s = play(s, 'g8', 'f6');
const mateAnalysis = analyzePosition(s);
assert(mateAnalysis.score >= 99000, 'analysis sees mate in 1, got ' + mateAnalysis.score);
assert.deepStrictEqual(mateAnalysis.bestMove.to, sq('f7'));

// Triple repetición: la clave de posición debe repetirse tras mover los caballos de vuelta
const key0 = positionKey(initialState());
s = initialState();
s = play(s, 'g1', 'f3'); s = play(s, 'g8', 'f6');
assert.notStrictEqual(positionKey(s), key0, 'different position after knight moves');
s = play(s, 'f3', 'g1'); s = play(s, 'f6', 'g8');
assert.strictEqual(positionKey(s), key0, 'knights back home = same position');
const rightsChanged = { ...initialState(), castling: { wK: false, wQ: true, bK: true, bQ: true } };
assert.notStrictEqual(positionKey(rightsChanged), key0, 'castling rights are part of the position');
s = initialState();
s = play(s, 'e2', 'e4'); s = play(s, 'a7', 'a6'); s = play(s, 'e4', 'e5'); s = play(s, 'd7', 'd5');
assert(positionKey(s).endsWith(' d6'), 'en passant square counts when capture is possible: ' + positionKey(s));

for (const study of STUDIES) {
  let sg = initialState();
  for (const [f, t] of study.moves) {
    const F = sq(f);
    const T = sq(t);
    const mv = legalMoves(sg, F.r, F.c).find((m) => m.to.r === T.r && m.to.c === T.c);
    assert(mv, study.id + ' legal line: ' + f + '-' + t);
    sg = applyMove(sg, mv);
  }
}

// Regla de los 50 movimientos: el reloj de medias jugadas avanza sin peones ni capturas y se reinicia con ambos
s = initialState();
assert.strictEqual(s.halfmove, 0);
s = play(s, 'g1', 'f3');
assert.strictEqual(s.halfmove, 1, 'knight move increments halfmove clock');
s = play(s, 'g8', 'f6');
assert.strictEqual(s.halfmove, 2);
s = play(s, 'e2', 'e4');
assert.strictEqual(s.halfmove, 0, 'pawn move resets halfmove clock');
s = play(s, 'd7', 'd5');
s = play(s, 'e4', 'd5');
assert.strictEqual(s.halfmove, 0, 'capture resets halfmove clock');

// Material insuficiente
function bareState(pieces) {
  const board = Array.from({ length: 8 }, () => Array(8).fill(null));
  board[7][4] = { type: 'k', color: 'w' };
  board[0][4] = { type: 'k', color: 'b' };
  for (const [type, color, squareText] of pieces) board[sq(squareText).r][sq(squareText).c] = { type, color };
  return { board, turn: 'w', castling: { wK: false, wQ: false, bK: false, bQ: false }, enPassant: null, halfmove: 0 };
}
assert.strictEqual(insufficientMaterial(bareState([]).board), true, 'bare kings draw');
assert.strictEqual(insufficientMaterial(bareState([['b', 'w', 'c1']]).board), true, 'K+B vs K draw');
assert.strictEqual(insufficientMaterial(bareState([['n', 'b', 'g8']]).board), true, 'K vs K+N draw');
assert.strictEqual(insufficientMaterial(bareState([['b', 'w', 'c1'], ['b', 'b', 'f8']]).board), true, 'same-colour bishops draw');
assert.strictEqual(insufficientMaterial(bareState([['b', 'w', 'c1'], ['b', 'b', 'c8']]).board), false, 'opposite-colour bishops can mate');
assert.strictEqual(insufficientMaterial(bareState([['p', 'w', 'e2']]).board), false, 'pawn can mate');

for (const game of GAMES) {
  let gg = initialState();
  for (const [f, t] of game.moves) {
    const F = sq(f);
    const T = sq(t);
    const mv = legalMoves(gg, F.r, F.c).find((m) => m.to.r === T.r && m.to.c === T.c);
    assert(mv, game.id + ' legal game line: ' + f + '-' + t);
    gg = applyMove(gg, mv);
  }
  assert.strictEqual(allLegalMoves(gg, gg.turn).length, 0, game.id + ' ends in mate');
  assert.strictEqual(inCheck(gg.board, gg.turn), true, game.id + ' ends in check');
}

console.log('ok: 20 opening moves, fools mate, en passant, castling, cpu mate-in-1, promotion');

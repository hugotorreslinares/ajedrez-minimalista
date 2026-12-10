'use strict';

var GLYPH = {
  wk: '\u2654', wq: '\u2655', wr: '\u2656', wb: '\u2657', wn: '\u2658', wp: '\u2659',
  bk: '\u265a', bq: '\u265b', br: '\u265c', bb: '\u265d', bn: '\u265e', bp: '\u265f'
};
var LETTER = { p: '', n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' };

function inBounds(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }
function opp(color) { return color === 'w' ? 'b' : 'w'; }
function sqName(r, c) { return 'abcdefgh'[c] + String(8 - r); }

function initialBoard() {
  var back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  var b = [];
  var r, c;
  for (r = 0; r < 8; r++) { b.push([null, null, null, null, null, null, null, null]); }
  for (c = 0; c < 8; c++) {
    b[0][c] = { type: back[c], color: 'b' };
    b[1][c] = { type: 'p', color: 'b' };
    b[6][c] = { type: 'p', color: 'w' };
    b[7][c] = { type: back[c], color: 'w' };
  }
  return b;
}

function initialState() {
  return {
    board: initialBoard(),
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null,
    halfmove: 0
  };
}

function cloneBoard(board) {
  // Copia superficial por filas: las piezas no se mutan nunca (la corona crea
  // una pieza nueva en applyMove), compartir referencias es seguro y rápido.
  return board.map(function (row) { return row.slice(); });
}

function findKing(board, color) {
  var r, c;
  for (r = 0; r < 8; r++) for (c = 0; c < 8; c++) {
    var p = board[r][c];
    if (p && p.type === 'k' && p.color === color) return { r: r, c: c };
  }
  return null;
}

function isAttacked(board, r, c, by) {
  var i, nr, nc, p;
  var pawnRow = by === 'w' ? r + 1 : r - 1;
  for (i = 0; i < 2; i++) {
    var pc = c + (i === 0 ? -1 : 1);
    if (inBounds(pawnRow, pc)) {
      p = board[pawnRow][pc];
      if (p && p.type === 'p' && p.color === by) return true;
    }
  }
  var jumps = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  for (i = 0; i < jumps.length; i++) {
    nr = r + jumps[i][0]; nc = c + jumps[i][1];
    if (inBounds(nr, nc)) { p = board[nr][nc]; if (p && p.color === by && p.type === 'n') return true; }
  }
  for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue;
    nr = r + dr; nc = c + dc;
    if (inBounds(nr, nc)) { p = board[nr][nc]; if (p && p.color === by && p.type === 'k') return true; }
  }
  var rays = [
    { dr: -1, dc: 0, types: 'rq' }, { dr: 1, dc: 0, types: 'rq' },
    { dr: 0, dc: -1, types: 'rq' }, { dr: 0, dc: 1, types: 'rq' },
    { dr: -1, dc: -1, types: 'bq' }, { dr: -1, dc: 1, types: 'bq' },
    { dr: 1, dc: -1, types: 'bq' }, { dr: 1, dc: 1, types: 'bq' }
  ];
  for (i = 0; i < rays.length; i++) {
    nr = r; nc = c;
    while (true) {
      nr += rays[i].dr; nc += rays[i].dc;
      if (!inBounds(nr, nc)) break;
      p = board[nr][nc];
      if (!p) continue;
      if (p.color === by && rays[i].types.indexOf(p.type) !== -1) return true;
      break;
    }
  }
  return false;
}

function inCheck(board, color) {
  var k = findKing(board, color);
  return k ? isAttacked(board, k.r, k.c, opp(color)) : false;
}

function pseudoMoves(state, r, c) {
  var board = state.board;
  var piece = board[r][c];
  if (!piece) return [];
  var color = piece.color;
  var moves = [];
  function add(tr, tc, extra) {
    if (!inBounds(tr, tc)) return;
    var target = board[tr][tc];
    if (target && target.color === color) return;
    var m = { from: { r: r, c: c }, to: { r: tr, c: tc } };
    if (extra) for (var key in extra) m[key] = extra[key];
    moves.push(m);
  }
  function slide(dirs) {
    dirs.forEach(function (d) {
      var nr = r, nc = c;
      while (true) {
        nr += d[0]; nc += d[1];
        if (!inBounds(nr, nc)) break;
        var t = board[nr][nc];
        if (!t) { add(nr, nc); continue; }
        if (t.color !== color) add(nr, nc);
        break;
      }
    });
  }
  if (piece.type === 'p') {
    var dir = color === 'w' ? -1 : 1;
    var startRow = color === 'w' ? 6 : 1;
    if (inBounds(r + dir, c) && !board[r + dir][c]) {
      add(r + dir, c);
      if (r === startRow && !board[r + 2 * dir][c]) add(r + 2 * dir, c);
    }
    [-1, 1].forEach(function (dc) {
      var tr = r + dir, tc = c + dc;
      if (!inBounds(tr, tc)) return;
      var t = board[tr][tc];
      if (t && t.color !== color) add(tr, tc);
      if (state.enPassant && state.enPassant.r === tr && state.enPassant.c === tc) add(tr, tc, { enPassant: true });
    });
  } else if (piece.type === 'n') {
    [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]].forEach(function (d) { add(r + d[0], c + d[1]); });
  } else if (piece.type === 'b') {
    slide([[-1,-1],[-1,1],[1,-1],[1,1]]);
  } else if (piece.type === 'r') {
    slide([[-1,0],[1,0],[0,-1],[0,1]]);
  } else if (piece.type === 'q') {
    slide([[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]]);
  } else if (piece.type === 'k') {
    for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
      if (dr || dc) add(r + dr, c + dc);
    }
    var home = color === 'w' ? 7 : 0;
    var enemy = opp(color);
    if (r === home && c === 4 && !inCheck(board, color)) {
      var kRight = color === 'w' ? state.castling.wK : state.castling.bK;
      var qRight = color === 'w' ? state.castling.wQ : state.castling.bQ;
      if (kRight && !board[home][5] && !board[home][6] && board[home][7] && board[home][7].type === 'r' && board[home][7].color === color &&
          !isAttacked(board, home, 5, enemy) && !isAttacked(board, home, 6, enemy)) add(home, 6, { castle: 'K' });
      if (qRight && !board[home][3] && !board[home][2] && !board[home][1] && board[home][0] && board[home][0].type === 'r' && board[home][0].color === color &&
          !isAttacked(board, home, 3, enemy) && !isAttacked(board, home, 2, enemy)) add(home, 2, { castle: 'Q' });
    }
  }
  return moves;
}

function applyMove(state, move) {
  var board = cloneBoard(state.board);
  var originalPiece = board[move.from.r][move.from.c];
  var piece = { type: originalPiece.type, color: originalPiece.color };
  var castling = {};
  for (var key in state.castling) castling[key] = state.castling[key];
  var isEnPassant = !!move.enPassant;
  if (isEnPassant) board[move.from.r][move.to.c] = null;
  var captured = isEnPassant ? state.board[move.from.r][move.to.c] : state.board[move.to.r][move.to.c];
  board[move.from.r][move.from.c] = null;
  board[move.to.r][move.to.c] = piece;
  if (piece.type === 'p' && (move.to.r === 0 || move.to.r === 7)) piece.type = 'q';
  if (move.castle === 'K') { board[move.to.r][5] = board[move.to.r][7]; board[move.to.r][7] = null; }
  if (move.castle === 'Q') { board[move.to.r][3] = board[move.to.r][0]; board[move.to.r][0] = null; }
  if (piece.type === 'k') { castling[piece.color + 'K'] = false; castling[piece.color + 'Q'] = false; }
  var rookHomes = { '7,0': 'wQ', '7,7': 'wK', '0,0': 'bQ', '0,7': 'bK' };
  var fromKey = move.from.r + ',' + move.from.c;
  var toKey = move.to.r + ',' + move.to.c;
  if (rookHomes[fromKey]) castling[rookHomes[fromKey]] = false;
  if (captured && captured.type === 'r' && rookHomes[toKey]) castling[rookHomes[toKey]] = false;
  var enPassant = null;
  if (piece.type === 'p' && Math.abs(move.to.r - move.from.r) === 2) {
    enPassant = { r: (move.from.r + move.to.r) / 2, c: move.from.c };
  }
  var halfmove = (piece.type === 'p' || captured) ? 0 : ((state.halfmove || 0) + 1);
  return { board: board, turn: opp(state.turn), castling: castling, enPassant: enPassant, halfmove: halfmove };
}

function legalMoves(state, r, c) {
  var piece = state.board[r][c];
  if (!piece || piece.color !== state.turn) return [];
  return pseudoMoves(state, r, c).filter(function (m) {
    return !inCheck(applyMove(state, m).board, piece.color);
  });
}

function allLegalMoves(state, color) {
  var savedTurn = state.turn;
  state.turn = color;
  var out = [];
  for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) out = out.concat(legalMoves(state, r, c));
  state.turn = savedTurn;
  return out;
}

function capturedPiece(state, move) {
  if (move.enPassant) return state.board[move.from.r][move.to.c];
  return state.board[move.to.r][move.to.c];
}

function notation(state, move) {
  if (move.castle === 'K') return 'O-O';
  if (move.castle === 'Q') return 'O-O-O';
  var piece = state.board[move.from.r][move.from.c];
  var capture = !!capturedPiece(state, move);
  var text = LETTER[piece.type] + (capture ? 'x' : '') + sqName(move.to.r, move.to.c);
  if (piece.type === 'p' && (move.to.r === 0 || move.to.r === 7)) text += '=Q';
  return text;
}

var PIECE_VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
var MATE_SCORE = 100000;

// Evaluación desde el punto de vista de las blancas: material + posición simple.
function evaluate(board) {
  var score = 0;
  for (var r = 0; r < 8; r++) {
    for (var c = 0; c < 8; c++) {
      var p = board[r][c];
      if (!p) continue;
      var sign = p.color === 'w' ? 1 : -1;
      var rel = p.color === 'w' ? r : 7 - r; // fila relativa al jugador (0 = coronación)
      var v = PIECE_VALUE[p.type];
      if (p.type === 'p') {
        v += (6 - rel) * 5;
        if (c >= 2 && c <= 5) v += 4;
      } else if (p.type === 'n') {
        var dc = Math.abs(3.5 - c);
        var dr = Math.abs(3.5 - r);
        v += Math.round((7 - (dc + dr)) * 3);
      } else if (p.type === 'b') {
        if (c === r || c === 7 - r) v += 8;
      } else if (p.type === 'r') {
        var pawnOnFile = false;
        for (var rr = 0; rr < 8; rr++) {
          var q = board[rr][c];
          if (q && q.type === 'p') pawnOnFile = true;
        }
        if (!pawnOnFile) v += 10;
        if (rel === 1) v += 12;
      } else if (p.type === 'q') {
        var empty = 0;
        for (var dr2 = -1; dr2 <= 1; dr2++) {
          for (var dc2 = -1; dc2 <= 1; dc2++) {
            if (!dr2 && !dc2) continue;
            var nr = r + dr2;
            var nc = c + dc2;
            if (inBounds(nr, nc) && !board[nr][nc]) empty++;
          }
        }
        v += empty;
      } else if (p.type === 'k') {
        if (rel === 7 && (c === 6 || c === 2 || c === 7 || c === 0)) v += 12;
        else if (rel === 7 && c >= 2 && c <= 5) v -= 8;
        if (rel < 5) v -= 10;
      }
      score += sign * v;
    }
  }
  return score;
}

function orderMoves(game, moves) {
  return moves
    .map(function (m) {
      var captured = capturedPiece(game, m);
      var s = 0;
      if (captured) s = PIECE_VALUE[captured.type] * 10 - PIECE_VALUE[game.board[m.from.r][m.from.c].type] / 10;
      if (m.to.r === 0 || m.to.r === 7) s += 900;
      return { m: m, s: s };
    })
    .sort(function (a, b) { return b.s - a.s; })
    .map(function (x) { return x.m; });
}

function search(game, depth, alpha, beta, ply, ctx) {
  ctx.nodes += 1;
  if ((ctx.nodes & 1023) === 0 && Date.now() > ctx.deadline) ctx.aborted = true;
  if (ctx.aborted) return (game.turn === 'w' ? 1 : -1) * evaluate(game.board);
  var moves = allLegalMoves(game, game.turn);
  if (moves.length === 0) return inCheck(game.board, game.turn) ? -MATE_SCORE + ply : 0;
  if (depth === 0) return (game.turn === 'w' ? 1 : -1) * evaluate(game.board);
  var best = -Infinity;
  var ordered = orderMoves(game, moves);
  for (var i = 0; i < ordered.length; i++) {
    var score = -search(applyMove(game, ordered[i]), depth - 1, -beta, -alpha, ply + 1, ctx);
    if (ctx.aborted) return best === -Infinity ? (game.turn === 'w' ? 1 : -1) * evaluate(game.board) : best;
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

// level: 'facil' | 'normal' | 'dificil'. Devuelve un movimiento legal o null.
function findBestMove(game, level) {
  var moves = allLegalMoves(game, game.turn);
  if (moves.length === 0) return null;
  if (level === 'facil' && Math.random() < 0.5) {
    return moves[Math.floor(Math.random() * moves.length)];
  }
  var targetDepth = level === 'facil' ? 1 : level === 'dificil' ? 3 : 2;
  return rootSearch(game, moves, targetDepth, level === 'dificil' ? 1200 : 600).bestMove;
}

function rootSearch(game, moves, targetDepth, budgetMs) {
  // Profundización iterativa con límite de tiempo: si se agota, se conserva
  // la mejor jugada de la profundidad completada anterior (nunca se cuelga).
  var ctx = { nodes: 0, deadline: Date.now() + budgetMs, aborted: false };
  var ordered = orderMoves(game, moves);
  var side = game.turn === 'w' ? 1 : -1;
  var bestMove = ordered[0];
  var bestScore = side * evaluate(game.board);
  for (var depth = 1; depth <= targetDepth; depth++) {
    ctx.aborted = false;
    var alpha = -Infinity;
    var depthBestScore = -Infinity;
    var depthBest = null;
    for (var i = 0; i < ordered.length; i++) {
      var score = -search(applyMove(game, ordered[i]), depth - 1, -Infinity, -alpha, 1, ctx);
      if (ctx.aborted) break;
      if (score > depthBestScore) { depthBestScore = score; depthBest = ordered[i]; }
      if (score > alpha) alpha = score;
    }
    if (ctx.aborted) break;
    if (depthBest) { bestMove = depthBest; bestScore = depthBestScore; }
  }
  return { score: bestScore, bestMove: bestMove };
}

// Análisis de una posición: puntuación en centipeones desde el punto de vista
// del jugador en turno (mate = ±(MATE_SCORE - ply)) y mejor jugada a profundidad 2.
function analyzePosition(game) {
  var moves = allLegalMoves(game, game.turn);
  if (moves.length === 0) {
    return { score: inCheck(game.board, game.turn) ? -MATE_SCORE : 0, bestMove: null, terminal: true };
  }
  var res = rootSearch(game, moves, 2, 500);
  return { score: res.score, bestMove: res.bestMove, terminal: false };
}

// Clave canónica de posición para la regla de triple repetición: piezas,
// turno, derechos de enroque y captura al paso (solo si es posible capturar).
function positionKey(state) {
  var key = '';
  for (var r = 0; r < 8; r++) {
    for (var c = 0; c < 8; c++) {
      var p = state.board[r][c];
      key += p ? (p.color === 'w' ? p.type.toUpperCase() : p.type) : '.';
    }
    key += '/';
  }
  key += ' ' + state.turn + ' ';
  var rights = '';
  if (state.castling.wK) rights += 'K';
  if (state.castling.wQ) rights += 'Q';
  if (state.castling.bK) rights += 'k';
  if (state.castling.bQ) rights += 'q';
  key += (rights || '-');
  var ep = '-';
  if (state.enPassant) {
    var epSq = state.enPassant;
    var pawnRow = state.turn === 'w' ? epSq.r + 1 : epSq.r - 1;
    for (var dc = -1; dc <= 1; dc += 2) {
      var pawn = inBounds(pawnRow, epSq.c + dc) ? state.board[pawnRow][epSq.c + dc] : null;
      if (pawn && pawn.type === 'p' && pawn.color === state.turn) ep = sqName(epSq.r, epSq.c);
    }
  }
  key += ' ' + ep;
  return key;
}

// Material insuficiente para dar mate (posición muerta): solo reyes, un solo
// menor, o todos alfiles en casillas del mismo color.
function insufficientMaterial(board) {
  var minors = [];
  for (var r = 0; r < 8; r++) {
    for (var c = 0; c < 8; c++) {
      var p = board[r][c];
      if (!p || p.type === 'k') continue;
      if (p.type === 'p' || p.type === 'r' || p.type === 'q') return false;
      minors.push({ type: p.type, parity: (r + c) % 2 });
    }
  }
  if (minors.length === 0) return true;
  if (minors.length === 1) return true;
  return minors.every(function (m) { return m.type === 'b' && m.parity === minors[0].parity; });
}

export { GLYPH, LETTER, inBounds, opp, sqName, initialState, findKing, isAttacked, inCheck, legalMoves, allLegalMoves, applyMove, capturedPiece, notation, evaluate, findBestMove, analyzePosition, positionKey, insufficientMaterial };

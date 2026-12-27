import React, { Suspense, useEffect, useMemo, useReducer, useRef, useState } from 'react';

const Board3D = React.lazy(() => import('./Board3D.jsx'));
import {
  GLYPH, initialState, legalMoves, allLegalMoves, applyMove,
  inCheck, notation, capturedPiece, sqName, findKing, findBestMove, analyzePosition, positionKey, insufficientMaterial,
} from './engine.js';
import { STUDIES } from './studies.js';
import { GAMES } from './games.js';
import { dailyPuzzle } from './puzzles.js';

// Piezas SVG con relleno explícito: blancas rellenas de blanco con borde negro.
const PieceIcon = React.memo(function PieceIcon({ piece }) {
  if (!piece) return null;
  const fill = piece.color === 'w' ? '#fff' : '#111';
  const contrast = piece.color === 'w' ? '#111' : '#fff';
  const s = { fill, stroke: '#111', strokeWidth: 5, strokeLinejoin: 'round', strokeLinecap: 'round' };
  const base = <path d="M20 88 H80 L74 76 H26 Z" {...s} />;
  let body = null;
  if (piece.type === 'p') {
    body = (
      <>
        <circle cx="50" cy="30" r="14" {...s} />
        <path d="M34 78 C34 58 42 50 50 50 C58 50 66 58 66 78 Z" {...s} />
        <rect x="30" y="48" width="40" height="9" rx="4" {...s} />
      </>
    );
  } else if (piece.type === 'r') {
    body = <path d="M28 36 V16 H40 V28 H46 V16 H54 V28 H60 V16 H72 V36 H65 L61 76 H39 L35 36 Z" {...s} />;
  } else if (piece.type === 'n') {
    body = (
      <>
        <path d="M28 76 V60 C28 47 36 39 44 33 L37 20 L49 26 C59 19 71 26 75 39 L79 53 L66 55 C64 46 58 44 54 49 L59 62 L63 76 Z" {...s} />
        <circle cx="54" cy="36" r="3.5" fill={contrast} stroke="none" />
      </>
    );
  } else if (piece.type === 'b') {
    body = (
      <>
        <circle cx="50" cy="15" r="6" {...s} />
        <path d="M50 22 C62 34 68 44 68 56 C68 66 60 70 50 70 C40 70 32 66 32 56 C32 44 38 34 50 22 Z" {...s} />
        <path d="M43 49 L57 61" stroke={contrast} strokeWidth="7" fill="none" strokeLinecap="round" />
        <rect x="30" y="68" width="40" height="9" rx="4" {...s} />
      </>
    );
  } else if (piece.type === 'q') {
    body = (
      <>
        <circle cx="21" cy="25" r="6" {...s} />
        <circle cx="50" cy="19" r="6" {...s} />
        <circle cx="79" cy="25" r="6" {...s} />
        <path d="M24 68 L20 30 L38 49 L50 27 L62 49 L80 30 L76 68 Z" {...s} />
        <path d="M33 68 H67 L63 78 H37 Z" {...s} />
        <circle cx="50" cy="59" r="4" fill={contrast} stroke="none" />
      </>
    );
  } else {
    body = (
      <>
        <path d="M46 10 H54 V20 H64 V28 H54 V37 H46 V28 H36 V20 H46 Z" {...s} />
        <path d="M28 70 L34 41 L44 54 L50 39 L56 54 L66 41 L72 70 Z" {...s} />
        <rect x="29" y="69" width="42" height="8" rx="3" {...s} />
      </>
    );
  }
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      {body}
      {base}
    </svg>
  );
});

function squareStyle(sq, flipped) {
  const x = flipped ? 7 - sq.c : sq.c;
  const y = flipped ? 7 - sq.r : sq.r;
  return { left: (x * 12.5) + '%', top: (y * 12.5) + '%' };
}

function AnimatedPiece({ piece, from, to, flipped, onDone }) {
  const [pos, setPos] = useState(from);
  useEffect(() => {
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => { raf2 = requestAnimationFrame(() => setPos(to)); });
    const timer = setTimeout(onDone, 280);
    return () => { cancelAnimationFrame(raf1); if (raf2) cancelAnimationFrame(raf2); clearTimeout(timer); };
    // Solo al montar: from/to son de la jugada que originó la animación.
  }, []);
  return (
    <span className="anim-piece" style={squareStyle(pos, flipped)}>
      <PieceIcon piece={piece} />
    </span>
  );
}

function renderCaptured(list) {
  const types = ['k', 'q', 'r', 'b', 'n', 'p'];
  const whiteGlyphs = [GLYPH.wk, GLYPH.wq, GLYPH.wr, GLYPH.wb, GLYPH.wn, GLYPH.wp];
  const blackGlyphs = [GLYPH.bk, GLYPH.bq, GLYPH.br, GLYPH.bb, GLYPH.bn, GLYPH.bp];
  return list.map((item, i) => {
    if (typeof item === 'string') {
      const wi = whiteGlyphs.indexOf(item);
      const bi = blackGlyphs.indexOf(item);
      if (wi >= 0) return <span key={i}><PieceIcon piece={{ type: types[wi], color: 'w' }} /></span>;
      if (bi >= 0) return <span key={i}><PieceIcon piece={{ type: types[bi], color: 'b' }} /></span>;
      return <span key={i}>{item}</span>;
    }
    return <span key={i}><PieceIcon piece={item} /></span>;
  });
}
const PEER_PREFIX = 'ajedrez-minimalista-v1-';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

function genCode() {
  let code = '';
  for (let i = 0; i < 6; i++) code += CODE_ALPHABET.charAt(Math.floor(Math.random() * CODE_ALPHABET.length));
  return code;
}

const ENV_RELAY_URL = (import.meta.env && import.meta.env.VITE_RELAY_URL) || null;
function relayUrlForPage() {
  if (ENV_RELAY_URL) return ENV_RELAY_URL;
  // El servidor relay inyecta esta marca en el HTML que sirve: solo esas
  // páginas usan WebSocket; el resto usa PeerJS. Así no se mezclan transportes
  // por servir dist/ en el puerto 3000 con otro servidor estático.
  if (typeof window !== 'undefined' && window.__RELAY_WS__) return window.__RELAY_WS__;
  return null;
}

const SAVE_KEY = 'ajedrez-guardada-v1';
const NAME_KEY = 'ajedrez-nombre';

const ACCOUNT_KEY = 'ajedrez-account';
const SYNC_KEY = 'ajedrez-synced-games';

function loadAccount() {
  try {
    const parsed = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || 'null');
    return parsed && parsed.name && parsed.token ? parsed : null;
  } catch (e) { return null; }
}

function loadSyncedIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SYNC_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) { return []; }
}

function apiBaseFromRelay() {
  const relay = relayUrlForPage();
  if (!relay) return null;
  return relay.replace(/^ws/, 'http').replace(/\/ws$/, '');
}

function loadPlayerName() {
  try { return localStorage.getItem(NAME_KEY) || ''; } catch (e) { return ''; }
}
const ARCHIVE_KEY = 'ajedrez-archivo-v1';

function newGameId() { return 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

function cleanUrlCode() {
  try { window.history.replaceState(null, '', window.location.pathname); } catch (e) { /* noop */ }
}

function publicShareUrl() {
  try {
    const u = new URL(window.location.href);
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') {
      return 'https://hugotorreslinares.github.io/ajedrez-minimalista/';
    }
    u.search = '';
    u.hash = '';
    return u.href;
  } catch (e) {
    return 'https://hugotorreslinares.github.io/ajedrez-minimalista/';
  }
}

function invitationLink(code) {
  if (typeof window === 'undefined' || !code) return '';
  return window.location.href.split('#')[0].split('?')[0] + '?code=' + code;
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

function sqCoord(s) { return { r: 8 - Number(s[1]), c: 'abcdefgh'.indexOf(s[0]) }; }

function formatClock(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function loadArchive() {
  try {
    const parsed = JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((r) => r && r.id && r.result) : [];
  } catch (e) { return []; }
}

const PIECE_NAMES = { p: 'Peón', n: 'Caballo (N)', b: 'Alfil (B)', r: 'Torre (R)', q: 'Dama (Q)', k: 'Rey (K)' };

function analysisSummary(rows) {
  const count = (label) => rows.filter((r) => r.label === label).length;
  return 'Mejores: ' + (count('La mejor') + count('Exacta')) + ' · Buenas: ' + count('Buena') + ' · Imprecisiones: ' + count('Imprecisión') + ' · Errores: ' + count('Error') + ' · Graves: ' + count('Grave');
}

function resultLabel(rec) {
  if (rec.result === 'draw') return 'Empate';
  if (rec.mode === 'local') return rec.result === 'w' ? 'Ganan blancas' : 'Ganan negras';
  return rec.myColor === rec.result ? 'Ganada' : 'Perdida';
}

function resultClass(rec) {
  if (rec.result === 'draw') return 'draw';
  if (rec.mode === 'local') return 'localwin';
  return rec.myColor === rec.result ? 'win' : 'lose';
}

function recordModeLabel(rec) {
  if (rec.mode === 'cpu') return 'CPU ' + (rec.difficulty === 'facil' ? 'Fácil' : rec.difficulty === 'dificil' ? 'Difícil' : 'Normal');
  if (rec.mode === 'online') return 'Online';
  if (rec.mode === 'study') return 'Estudio';
  if (rec.mode === 'puzzle') return 'Puzzle diario';
  return 'Local · 2 jugadores';
}
const PLAYER_KEY = 'ajedrez-player-id-v1';

function getPlayerId() {
  try {
    const sessionId = sessionStorage.getItem(PLAYER_KEY + '-session');
    if (sessionId) return sessionId;
    let id = localStorage.getItem(PLAYER_KEY);
    if (!id) {
      id = (window.crypto && window.crypto.randomUUID)
        ? window.crypto.randomUUID()
        : 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      localStorage.setItem(PLAYER_KEY, id);
    }
    return id;
  } catch (e) { return 'anon'; }
}

function loadSavedGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (!saved || saved.version !== 1 || !saved.ui || !saved.ui.game ||
        !Array.isArray(saved.ui.game.board) || saved.ui.game.board.length !== 8 ||
        !Array.isArray(saved.ui.history)) return null;
    return saved;
  } catch (e) { return null; }
}

function findMove(game, from, to) {
  return legalMoves(game, from.r, from.c).find((m) => m.to.r === to.r && m.to.c === to.c) || null;
}

function initialUiState() {
  const game = initialState();
  return {
    game,
    history: [],
    coords: [],
    capturedByWhite: [],
    capturedByBlack: [],
    counts: { [positionKey(game)]: 1 },
  };
}

function applyToUi(state, move) {
  const captured = capturedPiece(state.game, move);
  const nextGame = applyMove(state.game, move);
  const baseCounts = state.counts || { [positionKey(state.game)]: 1 };
  const nextKey = positionKey(nextGame);
  const counts = { ...baseCounts, [nextKey]: (baseCounts[nextKey] || 0) + 1 };
  return {
    game: nextGame,
    counts,
    history: [...state.history, notation(state.game, move)],
    coords: [...state.coords, { from: { r: move.from.r, c: move.from.c }, to: { r: move.to.r, c: move.to.c } }],
    capturedByWhite: captured && state.game.turn === 'w' ? [...state.capturedByWhite, captured] : state.capturedByWhite,
    capturedByBlack: captured && state.game.turn === 'b' ? [...state.capturedByBlack, captured] : state.capturedByBlack,
  };
}

function reducer(state, action) {
  if (action.type === 'RESET') return initialUiState();
  if (action.type === 'RESTORE') return action.snapshot;
  if (action.type === 'APPLY') return applyToUi(state, action.move);
  if (action.type === 'REBUILD') {
    let next = initialUiState();
    for (const coord of action.coords) {
      const move = findMove(next.game, coord.from, coord.to);
      if (!move) break;
      next = applyToUi(next, move);
    }
    return next;
  }
  return state;
}

export default function App() {
  const [ui, dispatch] = useReducer(reducer, null, initialUiState);
  const [selected, setSelected] = useState(null);
  const [flipped, setFlipped] = useState(false);
  const [onlineStatus, setOnlineStatus] = useState('Elige cómo jugar.');
  const [roomCode, setRoomCode] = useState(null);
  const [myColor, setMyColor] = useState(null);
  const [isOnline, setIsOnline] = useState(false);
  const [mode, setMode] = useState('menu'); // 'menu' | 'local' | 'online' | 'cpu'
  const [navTab, setNavTab] = useState('cpu'); // pestaña del menú: 'cpu' | 'online' | 'local'
  const [difficulty, setDifficulty] = useState('normal');
  const difficultyLabel = difficulty === 'facil' ? 'Fácil' : difficulty === 'dificil' ? 'Difícil' : 'Normal';
  const [nativeFs, setNativeFs] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const appRef = useRef(null);
  const [playerName, setPlayerName] = useState(loadPlayerName);
  const [opponentName, setOpponentName] = useState('');
  const [pendingAction, setPendingAction] = useState(null);
  const [account, setAccount] = useState(loadAccount);
  const [acctUser, setAcctUser] = useState('');
  const [acctPass, setAcctPass] = useState('');
  const [accountMsg, setAccountMsg] = useState('');
  const [reminderOn, setReminderOn] = useState(false);
  const accountRef = useRef(account);
  accountRef.current = account;
  const nameInputRef = useRef(null);
  const playerNameRef = useRef(playerName);
  playerNameRef.current = playerName;
  const helloSentRef = useRef(false);
  const [joinCode, setJoinCode] = useState(() => {
    try { return (new URLSearchParams(window.location.search).get('code') || '').toUpperCase().slice(0, 6); }
    catch (e) { return ''; }
  });

  const [savedGame, setSavedGame] = useState(loadSavedGame);
  const [archive, setArchive] = useState(loadArchive);
  const [showArchive, setShowArchive] = useState(false);
  const [saveBoxOpen, setSaveBoxOpen] = useState(false);
  const [showStudies, setShowStudies] = useState(false);
  const [showGames, setShowGames] = useState(false);
  const [animations, setAnimations] = useState([]);
  const animIdRef = useRef(0);
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 768);
  const sidebarRef = useRef(null);
  const menuButtonRef = useRef(null);
  const resultDialogRef = useRef(null);
  const [focusSquare, setFocusSquare] = useState({ r: 6, c: 4 });
  const [cpuColor, setCpuColor] = useState('w');
  const [studyId, setStudyId] = useState(STUDIES[0].id);
  const [puzzle, setPuzzle] = useState(null);
  const [puzzleSolved, setPuzzleSolved] = useState(false);
  const [puzzleWrong, setPuzzleWrong] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playSpeedIdx, setPlaySpeedIdx] = useState(1); // 0 lenta, 1 normal, 2 rápida
  const [soundOn, setSoundOn] = useState(() => {
    try { return localStorage.getItem('ajedrez-sonido') !== '0'; } catch (e) { return true; }
  });
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const audioCtxRef = useRef(null);
  const outcomeSoundRef = useRef('');
  const [analysis, setAnalysis] = useState(null);
  const [hintMove, setHintMove] = useState(null);
  const [analysing, setAnalysing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState('');
  const analysisRunRef = useRef(0);

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    soundOnRef.current = next;
    try { localStorage.setItem('ajedrez-sonido', next ? '1' : '0'); } catch (e) { /* noop */ }
    if (next) setTimeout(() => playMoveSound('move'), 30);
  }
  const [view3d, setView3d] = useState(() => {
    try { return localStorage.getItem('ajedrez-vista-3d') === '1'; } catch (e) { return false; }
  });

  function toggleView(v) {
    setView3d(v);
    try { localStorage.setItem('ajedrez-vista-3d', v ? '1' : '0'); } catch (e) { /* noop */ }
  }
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [isStandalone] = useState(() => typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || !!window.navigator.standalone));
  const [isIOS] = useState(() => typeof navigator !== 'undefined' && (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)));
  const deferredInstallRef = useRef(null);

  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); deferredInstallRef.current = e; };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  function installApp() {
    const deferred = deferredInstallRef.current;
    if (deferred) {
      deferred.prompt();
      if (deferred.userChoice) deferred.userChoice.finally(() => { deferredInstallRef.current = null; });
      setShowInstallHelp(false);
      return;
    }
    setShowInstallHelp((v) => !v);
  }

  function maybeCloseMobile() {
    if (typeof window !== 'undefined' && window.innerWidth < 768) setSidebarOpen(false);
  }

  const isMobileViewport = () => typeof window !== 'undefined' && window.innerWidth < 768;

  // Drawer móvil: Escape cierra y el foco vuelve al botón de menú.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && isMobileViewport() && sidebarOpen) {
        setSidebarOpen(false);
        if (menuButtonRef.current) menuButtonRef.current.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarOpen]);

  // Al abrir el drawer en móvil, enfocar su primer control para navegar con teclado.
  useEffect(() => {
    if (!sidebarOpen || !isMobileViewport()) return;
    const first = sidebarRef.current && sidebarRef.current.querySelector('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (first) first.focus();
  }, [sidebarOpen]);

  // Modal de resultado con <dialog> nativo: foco atrapado y cierre con Escape/cancel.
  useEffect(() => {
    const dlg = resultDialogRef.current;
    if (!dlg) return;
    const shouldShow = Boolean(outcome && dismissedGameId !== gameId);
    if (shouldShow && !dlg.open) {
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
    } else if (!shouldShow && dlg.open) {
      dlg.close();
    }
  }, [outcome, dismissedGameId, gameId]);

  // Navegación por teclado del tablero: flechas mueven el foco lógico; Enter/Espacio selecciona.
  const keyPreviewRef = useRef(null);
  keyPreviewRef.current = previewPly;
  function onBoardKeyDown(e) {
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' '];
    if (!keys.includes(e.key)) return;
    if (keyPreviewRef.current != null) return;
    const dr = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    const dc = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (dr || dc) {
      e.preventDefault();
      const nr = Math.max(0, Math.min(7, focusSquare.r + dr));
      const nc = Math.max(0, Math.min(7, focusSquare.c + dc));
      setFocusSquare({ r: nr, c: nc });
      setTimeout(() => {
        const el = document.querySelector('[data-square-r="' + nr + '"][data-square-c="' + nc + '"]');
        if (el) el.focus({ preventScroll: true });
      }, 0);
      return;
    }
    // Enter/Espacio: sin preventDefault, el botón nativo ejecuta su click una sola vez.
  }
  const [clocks, setClocks] = useState({ w: 0, b: 0 });
  const [dismissedGameId, setDismissedGameId] = useState(null);
  const [sharePreview, setSharePreview] = useState('');
  const [resignedBy, setResignedBy] = useState(null);
  const [confirmResign, setConfirmResign] = useState(false);
  const [drawOfferSent, setDrawOfferSent] = useState(false);
  const [drawOfferReceived, setDrawOfferReceived] = useState(false);
  const [drawAgreement, setDrawAgreement] = useState(false);
  const [rematchSent, setRematchSent] = useState(false);
  const [rematchReceived, setRematchReceived] = useState(false);
  const [gameId, setGameId] = useState(newGameId);
  const peerRef = useRef(null);
  const playerIdRef = useRef(getPlayerId());
  const gameIdRef = useRef(gameId);
  gameIdRef.current = gameId;
  const archivedRef = useRef(null);
  const startedAtRef = useRef(Date.now());
  const connRef = useRef(null);
  const wsRef = useRef(null);
  const joinTimerRef = useRef(null);
  const uiRef = useRef(ui);
  uiRef.current = ui;
  const onlineRef = useRef(isOnline);
  onlineRef.current = isOnline;
  const myColorRef = useRef(myColor);
  myColorRef.current = myColor;

  const game = ui.game;
  const selectedMoves = useMemo(() => (selected ? legalMoves(game, selected.r, selected.c) : []), [game, selected]);
  const terminalInfo = useMemo(() => ({
    terminal: allLegalMoves(game, game.turn).length === 0,
    check: inCheck(game.board, game.turn),
    kingPos: findKing(game.board, game.turn),
  }), [game]);
  const repetitionCount = (ui.counts && ui.counts[positionKey(game)]) || 1;
  const isRepetitionDraw = repetitionCount >= 3;
  const isFiftyMoveDraw = (game.halfmove || 0) >= 100;
  const isInsufficientDraw = insufficientMaterial(game.board);
  const isDeadDraw = isFiftyMoveDraw || isInsufficientDraw;
  const terminal = terminalInfo.terminal || isRepetitionDraw || isDeadDraw;
  const check = terminalInfo.check;
  const kingPos = terminalInfo.kingPos;

  let statusText;
  if (resignedBy) {
    const winner = resignedBy === 'w' ? 'b' : 'w';
    statusText = 'Partida terminada · Ganan ' + (winner === 'w' ? 'blancas' : 'negras') + (mode === 'online' ? (resignedBy === myColor ? ' · Te has rendido' : ' · Tu rival se ha rendido') : '');
  } else if (drawAgreement) statusText = 'Tablas de acuerdo mutuo';
  else if (isDeadDraw) statusText = isFiftyMoveDraw ? 'Tablas por la regla de los 50 movimientos' : 'Tablas por material insuficiente';
  else if (isRepetitionDraw) statusText = 'Tablas por repetición';
  else if (terminal && check) statusText = 'Jaque mate. Gana: ' + (game.turn === 'w' ? 'negras' : 'blancas');
  else if (terminal) statusText = 'Tablas por ahogado';
  else statusText = 'Turno: ' + (game.turn === 'w' ? 'blancas' : 'negras') + (check ? ' (jaque)' : '');
  const whiteName = mode === 'online' ? (myColor === 'w' ? playerName || 'Tú' : opponentName || 'Rival') : '';
  const blackName = mode === 'online' ? (myColor === 'b' ? playerName || 'Tú' : opponentName || 'Rival') : '';
  const apiBase = apiBaseFromRelay();
  const lastMove = useMemo(() => {
    const last = ui.coords[ui.coords.length - 1];
    return last ? { from: last.from, to: last.to } : null;
  }, [ui.coords]);
  const [previewPly, setPreviewPly] = useState(null);
  const displayGame = (previewPly != null && analysis && analysis.positions && analysis.positions[previewPly]) ? analysis.positions[previewPly] : game;
  const displayLastMove = useMemo(() => {
    if (previewPly == null) return lastMove;
    return previewPly > 0 ? { from: ui.coords[previewPly - 1].from, to: ui.coords[previewPly - 1].to } : null;
  }, [previewPly, ui.coords, lastMove]);
  const effectiveSelectedMoves = previewPly != null ? [] : selectedMoves;
  const displayCheck = previewPly != null ? inCheck(displayGame.board, displayGame.turn) : check;
  const displayKingPos = previewPly != null ? findKing(displayGame.board, displayGame.turn) : kingPos;
  const liveEval = useMemo(() => (mode === 'menu' ? null : analyzePosition(displayGame)), [displayGame, mode]);
  const evalScoreWhite = liveEval ? (displayGame.turn === 'w' ? liveEval.score : -liveEval.score) : 0;
  const evalPct = !liveEval ? 50 : Math.abs(evalScoreWhite) >= 99000 ? (evalScoreWhite > 0 ? 100 : 0) : Math.round(50 + 50 * (2 / (1 + Math.exp(-0.00368 * evalScoreWhite)) - 1));
  const evalText = !liveEval ? '' : Math.abs(evalScoreWhite) >= 99000
    ? ((evalScoreWhite > 0 ? '#' : '-#') + Math.max(1, Math.ceil((100000 - Math.abs(evalScoreWhite)) / 2)))
    : ((evalScoreWhite > 0 ? '+' : '') + (evalScoreWhite / 100).toFixed(1));
  const openingName = useMemo(() => {
    if (mode === 'menu' || mode === 'study' || ui.coords.length < 2) return '';
    // Prefijo coincidente más largo con alguna línea de estudio: nombra la
    // familia jugada aunque luego se desvíe de la línea exacta.
    let bestStudy = null;
    let bestLen = -1;
    let tied = false;
    for (const study of STUDIES) {
      let len = 0;
      while (len < ui.coords.length && len < study.moves.length) {
        const coord = ui.coords[len];
        const ef = sqCoord(study.moves[len][0]);
        const et = sqCoord(study.moves[len][1]);
        if (coord.from.r !== ef.r || coord.from.c !== ef.c || coord.to.r !== et.r || coord.to.c !== et.c) break;
        len += 1;
      }
      if (len > bestLen) { bestLen = len; bestStudy = study; tied = false; }
      else if (len === bestLen) tied = true;
    }
    if (!bestStudy || bestLen < 2) return '';
    if (tied && bestLen < 4) return '';
    return bestStudy.title.split('·')[0].trim();
  }, [ui.coords, mode]);
  const materialDiff = useMemo(() => {
    const values = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    let diff = 0;
    game.board.forEach((row) => row.forEach((p) => {
      if (!p) return;
      diff += (p.color === 'w' ? values[p.type] : -values[p.type]);
    }));
    return diff;
  }, [game]);
  const currentStudy = [...STUDIES, ...GAMES].find((s) => s.id === studyId) || STUDIES[0];
  const modeContext = mode === 'cpu' ? 'Contra la computadora · ' + difficultyLabel : mode === 'online' ? 'Partida online' : mode === 'local' ? 'Local · 2 jugadores' : mode === 'study' ? 'Estudio · ' + currentStudy.title : mode === 'puzzle' ? 'Puzzle diario' : '';
  const studyPly = ui.coords.length;
  const nextStudyCoords = studyPly < currentStudy.moves.length ? currentStudy.moves[studyPly] : null;
  const nextStudyMove = nextStudyCoords ? findMove(game, sqCoord(nextStudyCoords[0]), sqCoord(nextStudyCoords[1])) : null;
  const studyDeviated = !!nextStudyCoords && ui.coords.some((coord, i) => {
    if (i >= currentStudy.moves.length) return false;
    const expFrom = sqCoord(currentStudy.moves[i][0]);
    const expTo = sqCoord(currentStudy.moves[i][1]);
    return coord.from.r !== expFrom.r || coord.from.c !== expFrom.c || coord.to.r !== expTo.r || coord.to.c !== expTo.c;
  });
  let outcome = null;
  if (resignedBy) outcome = { winner: resignedBy === 'w' ? 'b' : 'w' };
  else if (drawAgreement) outcome = { winner: null };
  else if (terminal) outcome = { winner: isDeadDraw ? null : check ? (game.turn === 'w' ? 'b' : 'w') : null };
  const outcomePerspective = mode === 'cpu' ? myColor : mode === 'online' ? myColor : null;
  const outcomeKind = !outcome ? null : outcome.winner === null ? 'draw' : !outcomePerspective ? (outcome.winner === 'w' ? 'white' : 'black') : outcome.winner === outcomePerspective ? 'win' : 'loss';
  const outcomeTitle = outcomeKind === 'win' ? '¡Victoria!' : outcomeKind === 'loss' ? 'Derrota' : outcomeKind === 'draw' ? 'Empate' : outcomeKind === 'white' ? '¡Ganan las blancas!' : outcomeKind === 'black' ? '¡Ganan las negras!' : '';
  const outcomeSub = !outcome ? '' : mode === 'online' ? (whiteName + ' vs ' + blackName + ' · ' + ui.history.length + ' jugadas') : mode === 'cpu' ? ('Contra la computadora · ' + difficultyLabel + ' · ' + ui.history.length + ' jugadas') : (ui.history.length + ' jugadas');

  useEffect(() => {
    return () => {
      if (joinTimerRef.current) clearTimeout(joinTimerRef.current);
      try { if (peerRef.current) peerRef.current.destroy(); } catch (e) { /* ya cerrado */ }
    };
  }, []);

  // Autosave en localStorage: al cerrar y volver, se ofrece continuar.
  useEffect(() => {
    if (savedGame && ui.history.length === 0) return; // aún no decidió el usuario
    try {
      if (ui.history.length === 0) localStorage.removeItem(SAVE_KEY);
      else localStorage.setItem(SAVE_KEY, JSON.stringify({
        version: 1, savedAt: Date.now(), ui, flipped,
        mode: mode === 'cpu' ? 'cpu' : isOnline ? 'online' : 'local', myColor, roomCode, clocks, resignedBy,
      }));
    } catch (e) { /* localStorage no disponible */ }
  }, [ui, flipped, isOnline, myColor, roomCode, savedGame, mode, resignedBy]); // clocks fuera a propósito: guardar cada segundo es desperdicio

  function continueSaved() {
    if (!savedGame) return;
    dispatch({ type: 'RESTORE', snapshot: savedGame.ui });
    setClocks(savedGame.clocks && typeof savedGame.clocks.w === 'number' ? savedGame.clocks : { w: 0, b: 0 });
    setResignedBy(savedGame.resignedBy || null);
    setSelected(null);
    setFlipped(!!savedGame.flipped);
    if (savedGame.mode === 'cpu') {
      setMode('cpu');
      setMyColor(savedGame.myColor || 'w');
      setOnlineStatus('Contra la computadora · ' + difficultyLabel);
    } else if (savedGame.mode === 'online') {
      setMode('local');
      setMyColor(savedGame.myColor || null);
      setOnlineStatus('Partida online guardada restaurada en este dispositivo, sin conexión con tu rival. Sigue jugando en local o entra de nuevo con tu código de partida.');
    } else {
      setMode('local');
      setOnlineStatus('Partida local restaurada.');
    }
    setSavedGame(null);
  }

  function discardSaved() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* noop */ }
    setSavedGame(null);
    setOnlineStatus('Partida guardada descartada.');
  }

  function resetBoard() {
    setPreviewPly(null);
    setPuzzleSolved(false);
    setHintMove(null);
    setPlaying(false);
    analysisRunRef.current += 1;
    setAnalysis(null);
    setAnalysing(false);
    setAnalysisProgress('');
    setOpponentName('');
    setResignedBy(null);
    setConfirmResign(false);
    setDrawOfferSent(false);
    setDrawOfferReceived(false);
    setDrawAgreement(false);
    setRematchSent(false);
    setRematchReceived(false);
    setClocks({ w: 0, b: 0 });
    const id = newGameId();
    setGameId(id);
    gameIdRef.current = id;
    archivedRef.current = null;
    startedAtRef.current = Date.now();
    dispatch({ type: 'RESET' });
    setSelected(null);
  }

  useEffect(() => {
    try { localStorage.setItem(ARCHIVE_KEY, JSON.stringify(archive)); } catch (e) { /* noop */ }
  }, [archive]);

  // Al terminar una partida (mate o tablas), archivarla una sola vez.
  useEffect(() => {
    if ((!terminal && !resignedBy && !drawAgreement) || archivedRef.current === gameId) return;
    const result = resignedBy ? (resignedBy === 'w' ? 'b' : 'w') : (drawAgreement || isDeadDraw) ? 'draw' : check ? (game.turn === 'w' ? 'b' : 'w') : 'draw';
    const signature = result + '|' + ui.history.join(' ') + '|' + (resignedBy ? 'resign:' + resignedBy : drawAgreement ? 'agree' : isDeadDraw ? 'dead' : 'mate') + '|' + (mode === 'online' ? whiteName + ' vs ' + blackName : '') + '|' + new Date().toISOString().slice(0, 10);
    archivedRef.current = gameId;
    if (archive.some((r) => r.signature === signature)) return;
    const record = {
      id: gameId,
      signature,
      endedAt: new Date().toISOString(),
      startedAt: new Date(startedAtRef.current).toISOString(),
      mode: mode === 'cpu' ? 'cpu' : mode === 'study' ? 'study' : mode === 'puzzle' ? 'puzzle' : isOnline ? 'online' : 'local',
      myColor: mode === 'cpu' ? myColor : isOnline ? myColor : null,
      difficulty: mode === 'cpu' ? difficulty : null,
      result,
      movesTotal: ui.history.length,
      movesText: ui.history.join(' '),
      whiteName: mode === 'online' ? whiteName : null,
      blackName: mode === 'online' ? blackName : null,
      myName: mode === 'online' ? playerName : null,
    };
    setArchive((prev) => (prev.some((r) => r.id === gameId || r.signature === signature) ? prev : [...prev, record].slice(-200)));
    uploadGameRecord(record);
  }, [terminal, check, game, ui, gameId, mode, isOnline, myColor, difficulty, archive, resignedBy, whiteName, blackName, playerName, drawAgreement, isDeadDraw]);

  // Tras archivar el fin de la partida (renuncia o tablas acordadas), salir
  // de la sala: URL sin código y al menú, para poder crear otra partida o
  // usar otro modo sin quedar ligado a esta.
  useEffect(() => {
    if ((!resignedBy && !drawAgreement) || mode !== 'online' || archivedRef.current !== gameId) return;
    goToMenu();
  }, [resignedBy, drawAgreement, mode, gameId]);

  function deleteRecord(id) {
    setArchive((prev) => prev.filter((r) => r.id !== id));
  }

  function sendData(data) {
    const ws = wsRef.current;
    if (ws && ws.readyState === 1) { try { ws.send(JSON.stringify({ action: 'relay', data })); } catch (e) { /* sin conexión */ } return; }
    const conn = connRef.current;
    if (conn && conn.open) { try { conn.send(data); } catch (e) { /* sin conexión */ } }
  }

  function playMoveSound(kind) {
    if (!soundOnRef.current) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtxRef.current) audioCtxRef.current = new AC();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume();
      const tone = (freq, dur, type, gain, delay) => {
        const t = ctx.currentTime + (delay || 0);
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(gain || 0.12, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      };
      if (kind === 'capture') { tone(180, 0.12, 'square', 0.14); tone(90, 0.18, 'square', 0.12, 0.02); }
      else if (kind === 'check') { tone(880, 0.14, 'sine', 0.14); tone(880, 0.14, 'sine', 0.14, 0.12); }
      else if (kind === 'castle') { tone(520, 0.09, 'sine', 0.12); tone(660, 0.12, 'sine', 0.12, 0.08); }
      else if (kind === 'win') { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'sine', 0.12, i * 0.11)); }
      else if (kind === 'lose') { [392, 330, 262].forEach((f, i) => tone(f, 0.2, 'sine', 0.12, i * 0.13)); }
      else if (kind === 'draw') { tone(440, 0.2, 'sine', 0.12); tone(440, 0.25, 'sine', 0.1, 0.15); }
      else if (kind === 'wrong') tone(160, 0.15, 'square', 0.12);
      else tone(440, 0.07, 'sine', 0.08);
      if (navigator.vibrate) navigator.vibrate(kind === 'capture' ? [25] : kind === 'check' ? [15, 40, 15] : 10);
    } catch (e) { /* sin audio */ }
  }

  function showHint() {
    if (terminal || resignedBy) return;
    if ((mode === 'online' || mode === 'cpu') && game.turn !== myColor) return;
    const res = analyzePosition(game);
    if (!res.bestMove) return;
    const hintPiece = game.board[res.bestMove.from.r][res.bestMove.from.c];
    setHintMove({ from: res.bestMove.from, to: res.bestMove.to, text: notation(game, res.bestMove), piece: hintPiece ? { type: hintPiece.type, color: hintPiece.color } : null });
  }

  function dispatchMoveWithAnimation(move, gameSnapshot) {
    setPreviewPly(null);
    setHintMove(null);
    const reduced = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced) {
      const entries = [];
      const movingPiece = gameSnapshot.board[move.from.r][move.from.c];
      const captured = capturedPiece(gameSnapshot, move);
      if (movingPiece) {
        animIdRef.current += 1;
        entries.push({
          key: 'a' + animIdRef.current,
          piece: { type: movingPiece.type, color: movingPiece.color },
          from: { r: move.from.r, c: move.from.c },
          to: { r: move.to.r, c: move.to.c },
          captured: captured ? { piece: { type: captured.type, color: captured.color }, at: move.enPassant ? { r: move.from.r, c: move.to.c } : { r: move.to.r, c: move.to.c } } : null,
        });
      }
      if (move.castle) {
        const rookFrom = move.castle === 'K' ? { r: move.to.r, c: 7 } : { r: move.to.r, c: 0 };
        const rookTo = move.castle === 'K' ? { r: move.to.r, c: 5 } : { r: move.to.r, c: 3 };
        const rookPiece = gameSnapshot.board[rookFrom.r][rookFrom.c];
        if (rookPiece) {
          animIdRef.current += 1;
          entries.push({ key: 'a' + animIdRef.current, piece: { type: rookPiece.type, color: rookPiece.color }, from: rookFrom, to: rookTo, captured: null });
        }
      }
      if (entries.length) setAnimations((prev) => [...prev, ...entries]);
    }
    try {
      const nextGame = applyMove(gameSnapshot, move);
      if (allLegalMoves(nextGame, nextGame.turn).length > 0) {
        const capturedNow = capturedPiece(gameSnapshot, move);
        playMoveSound(capturedNow ? 'capture' : move.castle ? 'castle' : inCheck(nextGame.board, nextGame.turn) ? 'check' : 'move');
      }
    } catch (e) { /* sin audio */ }
    dispatch({ type: 'APPLY', move });
  }

  function doMove(move) {
    if (mode === 'study') setPlaying(false);
    const coords = { from: { r: move.from.r, c: move.from.c }, to: { r: move.to.r, c: move.to.c } };
    dispatchMoveWithAnimation(move, game);
    if (mode === 'puzzle' && puzzle && move.from.r === puzzle.solution.from.r && move.from.c === puzzle.solution.from.c && move.to.r === puzzle.solution.to.r && move.to.c === puzzle.solution.to.c) {
      setPuzzleSolved(true);
      playMoveSound('win');
      setOnlineStatus('¡Mate! Puzzle diario resuelto.');
    }
    setSelected(null);
    if (onlineRef.current) sendData({ type: 'move', move: coords });
  }

  function startOnlineGame(color, moves, opponent) {
    setMode('online');
    resetBoard();
    setOpponentName(opponent || '');
    if (moves && moves.length) dispatch({ type: 'REBUILD', coords: moves });
    setMyColor(color);
    setIsOnline(true);
    setFlipped(color === 'b');
    setRoomCode(null);
    setOnlineStatus('Partida iniciada. Eres ' + (color === 'w' ? 'blancas' : 'negras') + '. ' + (color === 'w' ? 'Tu turno.' : 'Espera su turno.'));
  }

  function onPeerData(data) {
    if (!data || !data.type) return;
    if (data.type === 'start') {
      startOnlineGame(data.color || 'b', data.moves, data.name);
      if (!helloSentRef.current) {
        helloSentRef.current = true;
        sendData({ type: 'hello', name: playerNameRef.current });
      }
    } else if (data.type === 'hello') {
      setOpponentName(data.name || 'Rival');
    } else if (data.type === 'move' && data.move) {
      const move = findMove(uiRef.current.game, data.move.from, data.move.to);
      if (move) { dispatchMoveWithAnimation(move, uiRef.current.game); setSelected(null); }
      else { sendData({ type: 'resync-request' }); setOnlineStatus('Movimiento rival no calzó. Sincronizando partida…'); }
    } else if (data.type === 'resync-request') {
      sendData({ type: 'moves', moves: uiRef.current.coords });
    } else if (data.type === 'moves' && data.moves) {
      dispatch({ type: 'REBUILD', coords: data.moves });
      setSelected(null);
      setOnlineStatus('Partida sincronizada.');
    } else if (data.type === 'draw-offer') {
      setDrawOfferReceived(true);
      setOnlineStatus('Tu rival te ofrece tablas.');
    } else if (data.type === 'draw-accept') {
      setDrawOfferSent(false);
      setDrawAgreement(true);
      setOnlineStatus('Tablas aceptadas.');
    } else if (data.type === 'draw-decline') {
      setDrawOfferSent(false);
      setOnlineStatus('Tu rival rechazó las tablas.');
    } else if (data.type === 'rematch-offer') {
      setRematchReceived(true);
      setOnlineStatus('Tu rival quiere revancha.');
    } else if (data.type === 'rematch-accept') {
      resetBoard();
      setOnlineStatus('Revancha aceptada. ¡A jugar!');
    } else if (data.type === 'rematch-decline') {
      setRematchSent(false);
      setOnlineStatus('Tu rival no quiere revancha.');
    } else if (data.type === 'resign') {
      const loser = myColorRef.current === 'w' ? 'b' : 'w';
      setResignedBy(loser);
      setConfirmResign(false);
      setOnlineStatus('Tu rival ha terminado la partida. ¡Ganaste!');
    } else if (data.type === 'reset') {
      resetBoard();
      setOnlineStatus('Tu rival inició una nueva partida. Eres ' + (myColorRef.current === 'w' ? 'blancas.' : 'negras.'));
    }
  }

  function bindConnection(conn) {
    connRef.current = conn;
    conn.on('data', onPeerData);
    conn.on('close', () => { setOnlineStatus('Rival desconectado. La partida queda en pausa.'); });
    conn.on('error', () => { setOnlineStatus('Error de conexión con tu rival.'); });
  }

  function relayMessageHandler(event, code) {
    let msg = null;
    try { msg = JSON.parse(event.data); } catch (e) { return; }
    if (msg.action === 'created') {
      setRoomCode(code);
      setOnlineStatus('Esperando rival. Comparte el código ' + code + '.');
      try { window.history.replaceState(null, '', '?code=' + code); } catch (e) { /* file:// */ }
    } else if (msg.action === 'joined') {
      startOnlineGame(msg.color || 'b', msg.moves);
      if (msg.color === 'w') setOnlineStatus('Partida restaurada. Eres blancas. Esperando a tu rival…');
      else if (msg.moves && msg.moves.length) setOnlineStatus('Partida restaurada. Eres negras.');
    } else if (msg.action === 'peer-joined') {
      startOnlineGame('w', msg.moves);
      sendData({ type: 'start', color: 'b', moves: msg.moves || [], name: playerNameRef.current });
    } else if (msg.action === 'peer-back') {
      if (msg.moves && msg.moves.length) dispatch({ type: 'REBUILD', coords: msg.moves });
      setOnlineStatus('Tu rival volvió. Posición sincronizada.');
    } else if (msg.action === 'relay') {
      onPeerData(msg.data);
    } else if (msg.action === 'peer-left') {
      setOnlineStatus('Rival desconectado. La partida queda en pausa.');
    } else if (msg.action === 'error') {
      setOnlineStatus(msg.message || 'Error de conexión.');
    }
  }

  function openRelay(url, code, isHost) {
    const ws = new WebSocket(url);
    wsRef.current = ws;
    ws.onopen = () => { ws.send(JSON.stringify({ action: isHost ? 'create' : 'join', code, playerId: playerIdRef.current })); };
    ws.onmessage = (event) => relayMessageHandler(event, code);
    ws.onerror = () => { setOnlineStatus('Error conectando al servidor de partidas.'); };
    ws.onclose = () => { if (onlineRef.current) setOnlineStatus('Rival desconectado. La partida queda en pausa.'); };
  }

  function cleanupPeer() {
    if (joinTimerRef.current) { clearTimeout(joinTimerRef.current); joinTimerRef.current = null; }
    try { if (connRef.current) connRef.current.close(); } catch (e) { /* ya cerrado */ }
    try { if (peerRef.current) peerRef.current.destroy(); } catch (e) { /* ya cerrado */ }
    peerRef.current = null;
    connRef.current = null;
    helloSentRef.current = false;
    try { if (wsRef.current) wsRef.current.close(); } catch (e) { /* ya cerrado */ }
    wsRef.current = null;
  }

  async function accountRequest(path, opts) {
    if (!apiBase) throw new Error('Este servidor no tiene cuentas activas.');
    const res = await fetch(apiBase + path, {
      headers: {
        'Content-Type': 'application/json',
        ...(accountRef.current ? { Authorization: 'Bearer ' + accountRef.current.token } : {}),
      },
      ...(opts || {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Error del servidor.');
    return data;
  }

  function markSynced(id) {
    try {
      const ids = new Set(loadSyncedIds());
      ids.add(id);
      localStorage.setItem(SYNC_KEY, JSON.stringify([...ids]));
    } catch (e) { /* noop */ }
  }

  async function uploadGameRecord(record) {
    if (!apiBase || !accountRef.current) return;
    try {
      await accountRequest('/api/games', { method: 'POST', body: JSON.stringify({ ...record, clientId: record.id }) });
      markSynced(record.id);
    } catch (e) { /* se reintentará al iniciar sesión */ }
  }

  async function loadCloudGames() {
    if (!apiBase || !accountRef.current) return;
    try {
      const data = await accountRequest('/api/games');
      const cloud = Array.isArray(data.games) ? data.games : [];
      cloud.forEach((g) => { if (g.clientId) markSynced(g.clientId); });
      setArchive((prev) => {
        const byId = new Map(prev.map((r) => [r.id, r]));
        cloud.forEach((g) => {
          const localId = g.clientId || g.id;
          if (byId.has(localId)) return;
          byId.set(localId, {
            id: localId,
            signature: g.signature || '',
            endedAt: g.endedAt,
            startedAt: g.startedAt || g.endedAt,
            mode: g.mode || 'local',
            myColor: g.myColor || null,
            difficulty: g.difficulty || null,
            result: g.result,
            movesTotal: g.movesTotal || 0,
            movesText: g.movesText || '',
            whiteName: g.whiteName || null,
            blackName: g.blackName || null,
            myName: g.myName || null,
          });
        });
        return [...byId.values()].sort((a, b) => new Date(a.endedAt) - new Date(b.endedAt)).slice(-200);
      });
    } catch (e) {
      if (e.message && e.message.includes('Sesión inválida')) logoutAccount();
      else setAccountMsg(e.message || 'No se pudo cargar tu historial.');
    }
  }

  async function syncLocalArchiveToCloud(currentArchive) {
    const synced = new Set(loadSyncedIds());
    for (const rec of currentArchive) {
      if (synced.has(rec.id)) continue;
      await uploadGameRecord(rec);
    }
  }

  async function submitAccount(kind) {
    const name = acctUser.trim();
    if (name.length < 2 || name.length > 24) { setAccountMsg('El nombre debe tener entre 2 y 24 caracteres.'); return; }
    if (kind === 'register' && acctPass.length < 6) { setAccountMsg('La clave debe tener al menos 6 caracteres.'); return; }
    if (kind === 'login' && !acctPass) { setAccountMsg('Escribe tu clave.'); return; }
    try {
      const data = await accountRequest(kind === 'register' ? '/api/register' : '/api/login', {
        method: 'POST',
        body: JSON.stringify({ name, password: acctPass }),
      });
      const acc = { name: data.name, token: data.token };
      accountRef.current = acc;
      setAccount(acc);
      try { localStorage.setItem(ACCOUNT_KEY, JSON.stringify(acc)); } catch (e) { /* noop */ }
      setPlayerName(data.name);
      playerNameRef.current = data.name;
      setAcctPass('');
      setAccountMsg('');
      await syncLocalArchiveToCloud(archive);
      await loadCloudGames();
    } catch (e) {
      setAccountMsg(e.message || 'No se pudo iniciar sesión.');
    }
  }

  function logoutAccount() {
    accountRef.current = null;
    setAccount(null);
    setAcctPass('');
    setAccountMsg('');
    try { localStorage.removeItem(ACCOUNT_KEY); } catch (e) { /* noop */ }
  }

  useEffect(() => {
    if (accountRef.current) loadCloudGames();
    // Solo al montar: cargar el historial sincronizado si hay sesión.
  }, []);

  useEffect(() => {
    if (!apiBase || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => { if (sub) setReminderOn(true); })
      .catch(() => {});
  }, [apiBase]);

  async function toggleDailyReminder() {
    if (!apiBase) {
      setOnlineStatus('El recordatorio diario necesita el servidor de partidas en esta dirección.');
      return;
    }
    if (reminderOn) {
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await fetch(apiBase + '/api/push/unsubscribe', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(accountRef.current ? { Authorization: 'Bearer ' + accountRef.current.token } : {}),
            },
            body: JSON.stringify({ endpoint: sub.endpoint }),
          }).catch(() => {});
          await sub.unsubscribe();
        }
      } catch (e) { /* noop */ }
      setReminderOn(false);
      setOnlineStatus('Recordatorio diario desactivado.');
      return;
    }
    if (!isStandalone) {
      setShowInstallHelp(true);
      setOnlineStatus('Primero agrega la app a tu pantalla de inicio y ábrela desde ahí para activar el recordatorio.');
      return;
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !window.Notification) {
      setOnlineStatus('Este navegador no soporta notificaciones push.');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setOnlineStatus('Permiso de notificaciones denegado. Actívalo en los ajustes del navegador.');
        return;
      }
      const keyRes = await fetch(apiBase + '/api/push/vapid-public');
      const keyData = await keyRes.json().catch(() => ({}));
      if (!keyData.publicKey) {
        setOnlineStatus('El servidor aún no configura notificaciones (falta la clave VAPID).');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyData.publicKey),
      });
      const res = await fetch(apiBase + '/api/push/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accountRef.current ? { Authorization: 'Bearer ' + accountRef.current.token } : {}),
        },
        body: JSON.stringify({ subscription: sub, hour: 19, utcOffset: new Date().getTimezoneOffset() }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'No se pudo guardar la suscripción.');
      }
      setReminderOn(true);
      setOnlineStatus('Recordatorio diario activado a las 19:00. ¡Te esperamos!');
    } catch (e) {
      setOnlineStatus(e.message || 'No se pudo activar el recordatorio.');
    }
  }

  function confirmName() {
    const name = playerName.trim();
    if (!name) {
      setOnlineStatus('Escribe tu nombre para continuar.');
      if (nameInputRef.current) nameInputRef.current.focus();
      return;
    }
    try { localStorage.setItem(NAME_KEY, name); } catch (e) { /* noop */ }
    setPlayerName(name);
    playerNameRef.current = name;
    const pending = pendingAction;
    setPendingAction(null);
    if (pending && pending.type === 'join') joinGame(pending.code, name);
    else createGame(name);
  }

  async function createGame(nameOverride) {
    const name = ((typeof nameOverride === 'string' && nameOverride) || playerName).trim();
    if (!name) {
      setPendingAction({ type: 'create' });
      setOnlineStatus('Escribe tu nombre para crear la partida.');
      if (nameInputRef.current) nameInputRef.current.focus();
      return;
    }
    try { localStorage.setItem(NAME_KEY, name); } catch (e) { /* noop */ }
    playerNameRef.current = name;
    cleanupPeer();
    maybeCloseMobile();
    setMode('online');
    const code = genCode();
    setIsOnline(false);
    setMyColor('w');
    resetBoard();
    setOnlineStatus('Creando partida…');
    const relay = relayUrlForPage();
    if (relay) { openRelay(relay, code, true); return; }
    let Peer;
    try { Peer = (await import('peerjs')).default; } catch (e) {
      setMode('menu');
      setOnlineStatus('No se pudo cargar la conexión online. Revisa tu conexión e inténtalo de nuevo.');
      return;
    }
    const peer = new Peer(PEER_PREFIX + code, { config: ICE_CONFIG });
    peerRef.current = peer;
    peer.on('open', () => {
      setRoomCode(code);
      setOnlineStatus('Esperando rival. Comparte el código ' + code + '.');
      try { window.history.replaceState(null, '', '?code=' + code); } catch (e) { /* file:// */ }
    });
    peer.on('connection', (conn) => {
      if (connRef.current && connRef.current.open) { try { conn.close(); } catch (e) { /* noop */ } return; }
      bindConnection(conn);
      let started = false;
      const stuckTimer = setTimeout(() => {
        if (!started) setOnlineStatus('Tu rival lo intenta, pero la conexión no abre. Revisa que ambos abrieron la misma dirección (URL) en Chrome, Edge o Firefox, sin navegadores integrados ni incógnito.');
      }, 12000);
      conn.on('open', () => {
        clearTimeout(stuckTimer);
        if (started) return;
        started = true;
        startOnlineGame('w');
        sendData({ type: 'start', color: 'b', name: playerNameRef.current });
      });
      setOnlineStatus('Rival conectando…');
    });
    peer.on('error', (err) => {
      if (err && err.type === 'unavailable-id') setOnlineStatus('Ese código ya está en uso. Crea otra partida.');
      else setOnlineStatus('Error de red (' + (err && err.type ? err.type : 'PeerJS') + '). Intenta de nuevo.');
    });
  }

  async function joinGame(codeOverride, nameOverride) {
    const code = String((typeof codeOverride === 'string' && codeOverride) || joinCode).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) { setOnlineStatus('Ingresa un código de 6 caracteres.'); return; }
    const name = ((typeof nameOverride === 'string' && nameOverride) || playerName).trim();
    if (!name) {
      setPendingAction({ type: 'join', code });
      setOnlineStatus('Escribe tu nombre para entrar a la partida.');
      if (nameInputRef.current) nameInputRef.current.focus();
      return;
    }
    try { localStorage.setItem(NAME_KEY, name); } catch (e) { /* noop */ }
    playerNameRef.current = name;
    const relayForJoin = relayUrlForPage();
    let Peer;
    if (!relayForJoin) {
      try { Peer = (await import('peerjs')).default; } catch (e) {
        setOnlineStatus('No se pudo cargar la conexión online. Revisa tu conexión e inténtalo de nuevo.');
        return;
      }
    }
    cleanupPeer();
    maybeCloseMobile();
    setMode('online');
    setIsOnline(false);
    setMyColor('b');
    setOnlineStatus('Conectando con la partida ' + code + '…');
    const relay = relayUrlForPage();
    if (relay) { openRelay(relay, code, false); return; }
    const peer = new Peer(undefined, { config: ICE_CONFIG });
    peerRef.current = peer;
    peer.on('open', () => {
      const conn = peer.connect(PEER_PREFIX + code, { reliable: true, config: ICE_CONFIG });
      bindConnection(conn);
      joinTimerRef.current = setTimeout(() => {
        if (!onlineRef.current) setOnlineStatus('No se encontró la partida ' + code + ' en esta dirección. Tu rival y tú deben abrir exactamente la misma URL (no mezclar localhost con GitHub Pages), en Chrome, Edge o Firefox.');
      }, 10000);
      conn.on('open', () => { helloSentRef.current = true; sendData({ type: 'hello', name: playerNameRef.current }); setOnlineStatus('Conectado. Esperando inicio de tu rival…'); });
    });
    peer.on('error', (err) => {
      if (err && err.type === 'peer-unavailable') setOnlineStatus('Código no encontrado. Revisa el código e intenta de nuevo.');
      else setOnlineStatus('Error de red (' + (err && err.type ? err.type : 'PeerJS') + '). Intenta de nuevo.');
    });
  }

  function startCpu(colorOverride) {
    const human = (typeof colorOverride === 'string' && colorOverride) || cpuColor;
    cleanupPeer();
    maybeCloseMobile();
    setMode('cpu');
    setIsOnline(false);
    setMyColor(human);
    setFlipped(human === 'b');
    setRoomCode(null);
    resetBoard();
    setOnlineStatus('Contra la computadora · ' + difficultyLabel);
  }

  // Turno de la computadora: tras una pausa breve, responde según dificultad.
  useEffect(() => {
    if (mode !== 'cpu' || game.turn === myColor || terminal) return;
    setOnlineStatus('La computadora está pensando…');
    const timer = setTimeout(() => {
      const move = findBestMove(game, difficulty);
      if (move) {
        dispatchMoveWithAnimation(move, game);
        setSelected(null);
        setOnlineStatus('Tu turno.');
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [mode, game, difficulty, terminal, myColor]);

  function playLocal() {
    cleanupPeer();
    maybeCloseMobile();
    setMode('local');
    setIsOnline(false);
    setMyColor(null);
    setFlipped(false);
    setRoomCode(null);
    resetBoard();
    setOnlineStatus('Modo local: dos jugadores en este dispositivo.');
  }

  useEffect(() => {
    const onChange = () => setNativeFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  function exitFullscreen() {
    setFocusMode(false);
    if (document.fullscreenElement) {
      try { const p = document.exitFullscreen(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* noop */ }
    }
  }

  function toggleFullscreen() {
    if (document.fullscreenElement || focusMode) { exitFullscreen(); return; }
    maybeCloseMobile();
    const el = appRef.current;
    if (el && el.requestFullscreen) {
      try {
        const p = el.requestFullscreen();
        if (p && p.catch) p.catch(() => setFocusMode(true));
      } catch (e) { setFocusMode(true); }
    } else {
      setFocusMode(true); // respaldo: modo enfoque por CSS
    }
  }

  // Reloj de la partida: corre para el jugador en turno, sin contar antes de la primera jugada ni al terminar.
  useEffect(() => {
    if (mode === 'menu' || mode === 'study' || mode === 'puzzle' || terminal || resignedBy || drawAgreement || ui.history.length === 0 || (mode === 'online' && !isOnline)) return;
    const turn = game.turn;
    const timer = setInterval(() => {
      setClocks((prev) => ({ w: prev.w, b: prev.b, [turn]: prev[turn] + 1 }));
    }, 1000);
    return () => clearInterval(timer);
  }, [mode, terminal, resignedBy, ui.history.length, game.turn, isOnline]);

  function goToMenu() {
    if (mode === 'online') cleanUrlCode();
    maybeCloseMobile();
    cleanupPeer();
    setMode('menu');
    setIsOnline(false);
    setMyColor(null);
    setRoomCode(null);
    setOnlineStatus('Elige cómo jugar.');
  }

  // Enlace de invitación (?code=XXXXXX): unirse automáticamente al abrirlo.
  const autoJoinRef = useRef(false);
  useEffect(() => {
    if (autoJoinRef.current) return;
    const codeFromUrl = joinCode;
    if (codeFromUrl && codeFromUrl.length === 6) {
      autoJoinRef.current = true;
      setNavTab('online');
      const savedName = loadPlayerName();
      if (savedName) {
        setPlayerName(savedName);
        playerNameRef.current = savedName;
        joinGame(codeFromUrl, savedName);
      } else {
        setPendingAction({ type: 'join', code: codeFromUrl });
        setOnlineStatus('Te invitaron a una partida. Escribe tu nombre para entrar.');
        setTimeout(() => { if (nameInputRef.current) nameInputRef.current.focus(); }, 60);
      }
    }
    // Solo al montar: joinCode inicial ya viene de la URL.
  }, []);

  function buildShareImage() {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 980;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f7f7f5';
    ctx.fillRect(0, 0, 900, 980);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = outcomeKind === 'win' ? '#137333' : outcomeKind === 'loss' ? '#b00020' : '#111111';
    ctx.font = '700 62px system-ui, sans-serif';
    ctx.fillText(outcomeTitle, 450, 74);
    ctx.fillStyle = '#555555';
    ctx.font = '34px system-ui, sans-serif';
    ctx.fillText(outcomeSub, 450, 134);
    const bx = 105;
    const by = 175;
    const bs = 690;
    const sq = bs / 8;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#c9c9c4';
        ctx.fillRect(bx + c * sq, by + r * sq, sq, sq);
      }
    }
    ctx.font = '58px system-ui, sans-serif';
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = game.board[r][c];
        if (!piece) continue;
        const dr = flipped ? 7 - r : r;
        const dc = flipped ? 7 - c : c;
        const x = bx + (dc + 0.5) * sq;
        const y = by + (dr + 0.5) * sq + 3;
        const glyph = GLYPH[piece.color + piece.type];
        if (piece.color === 'w') {
          ctx.lineWidth = 7;
          ctx.strokeStyle = '#111111';
          ctx.strokeText(glyph, x, y);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(glyph, x, y);
        } else {
          ctx.fillStyle = '#111111';
          ctx.fillText(glyph, x, y);
        }
      }
    }
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 3;
    ctx.strokeRect(bx, by, bs, bs);
    ctx.fillStyle = '#777777';
    ctx.font = '26px system-ui, sans-serif';
    ctx.fillText('Ajedrez minimalista · hugotorreslinares.github.io/ajedrez-minimalista', 450, 925);
    return canvas;
  }

  function buildShareText() {
    if (mode === 'online') {
      if (outcomeKind === 'win') return '¡Gané mi partida de ajedrez contra ' + (opponentName || 'mi rival') + '! (' + whiteName + ' vs ' + blackName + ') ¿Te animas a jugar contra mí?';
      if (outcomeKind === 'loss') return 'Perdí mi partida de ajedrez contra ' + (opponentName || 'mi rival') + ' (' + whiteName + ' vs ' + blackName + '). ¿Quieres jugar contra mí?';
      return 'Empatamos una partida de ajedrez (' + whiteName + ' vs ' + blackName + '). ¿Juegas contra mí?';
    }
    if (mode === 'cpu') {
      if (outcomeKind === 'win') return '¡Le gané a la computadora en nivel ' + difficultyLabel + '! ¿Puedes conmigo en el ajedrez?';
      if (outcomeKind === 'loss') return 'Perdí contra la computadora (' + difficultyLabel + '). ¿Te animas a jugar contra mí?';
      return 'Empaté contra la computadora (' + difficultyLabel + '). ¿Juegas contra mí?';
    }
    return outcomeTitle.replace('¡', '') + ' en una partida de ajedrez de ' + ui.history.length + ' jugadas. ¿Juegas contra mí?';
  }

  async function shareResult() {
    const url = publicShareUrl();
    const text = buildShareText();
    let file = null;
    try {
      const blob = await new Promise((resolve) => { buildShareImage().toBlob(resolve, 'image/png'); });
      if (blob) file = new File([blob], 'partida-final.png', { type: 'image/png' });
    } catch (e) { file = null; }
    const shareData = { title: 'Ajedrez minimalista', text, url };
    try {
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) shareData.files = [file];
    } catch (e) { /* sin soporte de archivos */ }
    if (navigator.share) {
      try { await navigator.share(shareData); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    // Fallback (escritorio): Facebook no acepta adjuntar la imagen generada
    // por URL; se copia el texto y se abre el diálogo con la URL pública
    // (así sí muestra la imagen de vista previa del sitio).
    try { await navigator.clipboard.writeText(text + ' ' + url); } catch (e) { /* noop */ }
    const fb = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url);
    window.open(fb, '_blank', 'noopener,width=640,height=560');
    setOnlineStatus('Texto copiado: pégalo en Facebook (Ctrl+V) y adjunta la imagen de la partida.');
  }

  function playAgain() {
    handleReset();
  }

  useEffect(() => {
    if (!outcome || dismissedGameId === gameId) {
      if (sharePreview) setSharePreview('');
      return;
    }
    setSharePreview(buildShareImage().toDataURL('image/png'));
    // Solo al terminar una partida nueva: outcome cambia en cada render.
  }, [gameId, resignedBy, terminal, check]);

  function offerDraw() {
    if (mode !== 'online' || !isOnline || drawOfferSent || drawAgreement || resignedBy || terminal) return;
    setDrawOfferSent(true);
    sendData({ type: 'draw-offer' });
    setOnlineStatus('Ofreciste tablas a tu rival.');
  }

  function acceptDraw() {
    setDrawOfferReceived(false);
    setDrawAgreement(true);
    sendData({ type: 'draw-accept' });
    setOnlineStatus('Tablas aceptadas.');
  }

  function declineDraw() {
    setDrawOfferReceived(false);
    sendData({ type: 'draw-decline' });
    setOnlineStatus('Rechazaste las tablas de tu rival.');
  }

  function acceptRematch() {
    setRematchReceived(false);
    sendData({ type: 'rematch-accept' });
    resetBoard();
    setOnlineStatus('Revancha aceptada. ¡A jugar!');
  }

  function declineRematch() {
    setRematchReceived(false);
    sendData({ type: 'rematch-decline' });
    setOnlineStatus('Rechazaste la revancha.');
  }

  function resignGame() {
    if (!myColor || resignedBy) return;
    setResignedBy(myColor);
    setConfirmResign(false);
    sendData({ type: 'resign' });
    cleanUrlCode();
    setOnlineStatus('Has terminado la partida. Gana tu rival.');
  }

  function handleSquare(r, c) {
    if (previewPly != null) return;
    if (terminal || resignedBy || drawAgreement) return;
    if (mode === 'online' && !isOnline) return; // esperando conexión: aún no se mueve
    if (isOnline) {
      const wsOpen = wsRef.current && wsRef.current.readyState === 1;
      if (!wsOpen && (!connRef.current || !connRef.current.open)) { setOnlineStatus('Esperando conexión con tu rival…'); return; }
      if (game.turn !== myColor) return;
    }
    if (mode === 'cpu' && game.turn !== myColor) return;
    if (mode === 'puzzle' && puzzle) {
      if (game.turn !== puzzle.turn) return;
      const candidate = selectedMoves.find((m) => m.to.r === r && m.to.c === c);
      if (candidate) {
        const isSolution = candidate.from.r === puzzle.solution.from.r && candidate.from.c === puzzle.solution.from.c && candidate.to.r === puzzle.solution.to.r && candidate.to.c === puzzle.solution.to.c;
        if (!isSolution) {
          setPuzzleWrong(true);
          setOnlineStatus('Esa no es el mate. Inténtalo de nuevo.');
          playMoveSound('wrong');
          return;
        }
      }
    }
    const move = selectedMoves.find((m) => m.to.r === r && m.to.c === c);
    if (move) { doMove(move); return; }
    const piece = game.board[r][c];
    if (piece && piece.color === game.turn && (!isOnline || piece.color === myColor) && (mode !== 'cpu' || piece.color === myColor)) setSelected({ r, c });
    else setSelected(null);
  }

  // Sonido de fin de partida (victoria/derrota/tablas), una vez por partida.
  useEffect(() => {
    if (!outcomeKind) { outcomeSoundRef.current = ''; return; }
    const key = gameId + '-' + outcomeKind;
    if (outcomeSoundRef.current === key) return;
    outcomeSoundRef.current = key;
    playMoveSound(outcomeKind === 'win' || outcomeKind === 'white' ? 'win' : outcomeKind === 'loss' || outcomeKind === 'black' ? 'lose' : 'draw');
  }, [outcomeKind, gameId]);

  // Escape cierra el modal de resultado.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && outcome && dismissedGameId !== gameId) setDismissedGameId(gameId);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [outcome, dismissedGameId, gameId]);

  function undoMoves() {
    if (mode === 'online' || ui.coords.length === 0) return;
    setPreviewPly(null);
    setAnalysis(null);
    const remove = mode === 'cpu'
      ? (game.turn === myColor ? Math.min(2, ui.coords.length) : 1)
      : 1;
    if (remove <= 0) return;
    setAnimations([]);
    setSelected(null);
    dispatch({ type: 'REBUILD', coords: ui.coords.slice(0, ui.coords.length - remove) });
    setOnlineStatus(mode === 'cpu' ? 'Tu turno.' : 'Jugada deshecha.');
  }

  function runAnalysis() {
    if (!outcome || analysing) return;
    const runId = analysisRunRef.current + 1;
    analysisRunRef.current = runId;
    const coords = ui.coords;
    const histSnapshot = [...ui.history];
    const positions = [initialState()];
    let pos = positions[0];
    let ok = true;
    for (const coord of coords) {
      const mv = findMove(pos, coord.from, coord.to);
      if (!mv) { ok = false; break; }
      pos = applyMove(pos, mv);
      positions.push(pos);
    }
    if (!ok || positions.length !== coords.length + 1) {
      setOnlineStatus('No se pudo analizar esta partida.');
      return;
    }
    setAnalysing(true);
    setAnalysis(null);
    setAnalysisProgress('Analizando 0/' + positions.length + '…');
    (async () => {
      const analyses = [];
      for (let i = 0; i < positions.length; i++) {
        if (analysisRunRef.current !== runId) return;
        analyses.push(analyzePosition(positions[i]));
        setAnalysisProgress('Analizando ' + Math.min(i + 1, positions.length) + '/' + positions.length + '…');
        if (i % 2 === 1) await new Promise((r) => setTimeout(r, 0));
      }
      if (analysisRunRef.current !== runId) return;
      const cap = (v) => Math.max(-1000, Math.min(1000, v));
      const rows = coords.map((coord, i) => {
        const best = analyses[i].bestMove;
        const isBest = !!best && best.from.r === coord.from.r && best.from.c === coord.from.c && best.to.r === coord.to.r && best.to.c === coord.to.c;
        const loss = Math.max(0, cap(analyses[i].score) - cap(-analyses[i + 1].score));
        const label = isBest ? 'La mejor' : loss <= 20 ? 'Exacta' : loss <= 50 ? 'Buena' : loss <= 100 ? 'Imprecisión' : loss <= 250 ? 'Error' : 'Grave';
        const movedPiece = positions[i].board[coord.from.r][coord.from.c];
        return {
          notation: histSnapshot[i] || '',
          piece: movedPiece ? { type: movedPiece.type, color: movedPiece.color } : null,
          label,
          loss: Math.round(loss),
          bestNotation: isBest ? '' : best ? notation(positions[i], best) : '',
        };
      });
      setAnalysis({ gameId, rows, positions });
      setAnalysing(false);
      setAnalysisProgress('');
    })();
  }

  async function loadPuzzle() {
    const dateStr = new Date().toISOString().slice(0, 10);
    setOnlineStatus('Generando puzzle de hoy…');
    const pz = await dailyPuzzle(dateStr);
    if (!pz) {
      setOnlineStatus('Hoy no se pudo generar el puzzle. Inténtalo de nuevo mañana.');
      return;
    }
    cleanupPeer();
    maybeCloseMobile();
    setMode('puzzle');
    setPuzzle(pz);
    setPuzzleSolved(false);
    setPuzzleWrong(false);
    setIsOnline(false);
    setMyColor(pz.turn);
    setFlipped(pz.turn === 'b');
    setRoomCode(null);
    resetBoard();
    dispatch({ type: 'REBUILD', coords: pz.coords });
    setOnlineStatus('Puzzle diario: mate en 1 y gana.');
  }

  function loadStudy(study) {
    cleanupPeer();
    maybeCloseMobile();
    setMode('study');
    setNavTab('study');
    setStudyId(study.id);
    setIsOnline(false);
    setMyColor(null);
    setFlipped(false);
    setRoomCode(null);
    resetBoard();
    setOnlineStatus(study.title);
  }

  function togglePlay() {
    if (playing) { setPlaying(false); return; }
    if (studyDeviated || studyPly >= currentStudy.moves.length) loadStudy(currentStudy);
    setPlaying(true);
  }

  // Reproducción automática de la línea: una jugada cada tanto según velocidad.
  useEffect(() => {
    if (!playing || mode !== 'study') return;
    if (studyDeviated || !nextStudyMove) { setPlaying(false); return; }
    const delays = [1700, 1150, 650];
    const timer = setTimeout(() => { stepForward(); }, delays[playSpeedIdx]);
    return () => clearTimeout(timer);
  }, [playing, mode, game, studyDeviated, playSpeedIdx]); // sin nextStudyMove: su identidad cambia en cada render y resetearía el temporizador

  function stepForward() {
    if (!nextStudyMove || studyDeviated) return;
    dispatchMoveWithAnimation(nextStudyMove, game);
    setSelected(null);
  }

  function stepBack() {
    setPlaying(false);
    setPreviewPly(null);
    if (ui.coords.length === 0) return;
    setAnimations([]);
    setSelected(null);
    dispatch({ type: 'REBUILD', coords: ui.coords.slice(0, ui.coords.length - 1) });
  }

  function animatePreviewTransition(oldGame, newGame) {
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const keyOf = (p) => (p ? p.color + p.type : '');
    const used = new Set();
    const entries = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const np = newGame.board[r][c];
        const op = oldGame.board[r][c];
        if (!np || keyOf(np) === keyOf(op)) continue;
        const candidates = [];
        for (let or2 = 0; or2 < 8; or2++) {
          for (let oc = 0; oc < 8; oc++) {
            const cand = oldGame.board[or2][oc];
            if (!cand || keyOf(cand) !== keyOf(np)) continue;
            if (keyOf(newGame.board[or2][oc]) === keyOf(cand)) continue;
            if (used.has(or2 + ',' + oc)) continue;
            candidates.push({ or: or2, oc, dist: Math.abs(or2 - r) + Math.abs(oc - c) });
          }
        }
        if (!candidates.length) continue;
        candidates.sort((a, b) => a.dist - b.dist);
        const origin = candidates[0];
        used.add(origin.or + ',' + origin.oc);
        animIdRef.current += 1;
        entries.push({
          key: 'p' + animIdRef.current,
          piece: { type: np.type, color: np.color },
          from: { r: origin.or, c: origin.oc },
          to: { r, c },
          captured: op && keyOf(op) !== keyOf(np) ? { piece: { type: op.type, color: op.color }, at: { r, c } } : null,
        });
      }
    }
    if (entries.length) setAnimations((prev) => [...prev, ...entries]);
  }

  function jumpToPly(ply) {
    if (!analysis || !analysis.positions || !analysis.positions[ply]) return;
    animatePreviewTransition(displayGame, analysis.positions[ply]);
    setPreviewPly(ply);
    setSelected(null);
  }

  function exitPreview() {
    if (previewPly == null) return;
    animatePreviewTransition(displayGame, game);
    setPreviewPly(null);
    setSelected(null);
  }

  function handleReset() {
    maybeCloseMobile();
    if (mode === 'online' && isOnline && !outcome && !rematchSent) {
      setRematchSent(true);
      sendData({ type: 'rematch-offer' });
      setOnlineStatus('Petición de revancha enviada…');
      return;
    }
    resetBoard();
    if (isOnline) {
      sendData({ type: 'reset' });
      setOnlineStatus('Nueva partida. Eres ' + (myColor === 'w' ? 'blancas.' : 'negras.'));
    }
  }

  function copyCode() {
    if (!roomCode) return;
    const link = invitationLink(roomCode);
    const copied = () => setOnlineStatus('Enlace copiado. Compártelo con tu rival: solo tiene que abrirlo.');
    const fallback = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = link;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        copied();
      } catch (e) { setOnlineStatus('Copia el enlace manualmente: ' + link); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(copied, fallback);
    else fallback();
  }

  const rows = Array.from({ length: 8 }, (_, i) => (flipped ? 7 - i : i));
  const cols = rows;
  const difficultyButtons = (
    <select
      className="diff-select"
      value={difficulty}
      aria-label="Dificultad de la computadora"
      onChange={(e) => setDifficulty(e.target.value)}
    >
      <option value="facil">Fácil</option>
      <option value="normal">Normal</option>
      <option value="dificil">Difícil</option>
    </select>
  );

  const historyRows = [];
  for (let i = 0; i < ui.history.length; i += 2) {
    historyRows.push(
      <li key={i}>{ui.history[i]}{ui.history[i + 1] ? ' ' + ui.history[i + 1] : ''}</li>,
    );
  }

  return (
    <main ref={appRef} className={'app' + (sidebarOpen ? ' sb-open' : '') + (focusMode ? ' focus-mode' : '')}>
      <button type="button" ref={menuButtonRef} className="menu-btn-float" aria-label="Abrir o cerrar menú" aria-expanded={sidebarOpen} aria-controls="app-sidebar" onClick={() => setSidebarOpen((v) => !v)}>
        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square"/></svg>
      </button>
      <div className="view-cluster">
        <div className="vista-seg" role="group" aria-label="Vista">
          <button type="button" className={'diff-btn' + (!view3d ? ' active' : '')} aria-pressed={!view3d} onClick={() => toggleView(false)}>Minimalista</button>
          <button type="button" className={'diff-btn' + (view3d ? ' active' : '')} aria-pressed={view3d} onClick={() => toggleView(true)}>3D</button>
        </div>
        <button type="button" className="sound-btn" aria-label={soundOn ? 'Desactivar sonido' : 'Activar sonido'} aria-pressed={soundOn} title={soundOn ? 'Sonido activado' : 'Sonido desactivado'} onClick={toggleSound}>{soundOn ? <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4H4z" fill="currentColor"/><path d="M16 9c1.2 1.8 1.2 4.2 0 6M18.5 6.5c2.3 3.3 2.3 7.7 0 11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" strokeLinejoin="miter"/></svg> : <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4H4z" fill="currentColor"/><path d="M16 9l6 6M22 9l-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square"/></svg>}</button>
      </div>
      {sidebarOpen ? (
        <button type="button" className="side-backdrop" aria-label="Cerrar menú" onClick={() => setSidebarOpen(false)} />
      ) : null}
      {mode !== 'menu' && mode !== 'study' && mode !== 'puzzle' ? (
        <div className="mobile-clocks" aria-label="Reloj y turno">
          <span className={'mclock' + (game.turn === 'w' && !terminal ? ' active' : '')}>♔{whiteName ? ' ' + whiteName : ''} {formatClock(clocks.w)}</span>
          <span className="mclock-status" aria-live="polite">{statusText}</span>
          <span className={'mclock' + (game.turn === 'b' && !terminal ? ' active' : '')}>{blackName ? blackName + ' ' : ''}{formatClock(clocks.b)} ♚</span>
        </div>
      ) : null}

      <aside ref={sidebarRef} id="app-sidebar" className="sidebar">
        {mode !== 'menu' ? (<button type="button" className="side-exit" onClick={goToMenu}><span className="ic">←</span><span className="label">Menú principal</span></button>) : null}
        <h1>Ajedrez</h1>
        {mode === 'menu' ? <p className="panel-status" aria-live="polite">{onlineStatus}</p> : null}
        {mode !== 'menu' ? (<div className="mode-context"><span className="mode-name">{modeContext}</span><p className="side-status" aria-live="polite">{statusText}</p></div>) : null}
        {mode !== 'menu' && mode !== 'study' && mode !== 'puzzle' ? (
          <>
            <div className="clocks" aria-label="Reloj de la partida">
              <div className={'clockrow' + (game.turn === 'w' && !terminal ? ' active' : '')}><span>♔{whiteName ? ' ' + whiteName : ''}</span><span>{formatClock(clocks.w)}</span></div>
              <div className={'clockrow' + (game.turn === 'b' && !terminal ? ' active' : '')}><span>♚{blackName ? ' ' + blackName : ''}</span><span>{formatClock(clocks.b)}</span></div>
            </div>
            <p className="side-substatus" aria-live="polite">{onlineStatus}</p>
            <div className="eval-box">
              <span className="side-label">Evaluación</span>
              <div className="eval-bar" role="img" aria-label={'Evaluación: ' + evalText}>
                <div className="eval-white" style={{ width: evalPct + '%' }} />
              </div>
              <span className="eval-text">{evalText}{evalScoreWhite > 30 ? ' (blancas)' : evalScoreWhite < -30 ? ' (negras)' : ' (igualado)'}</span>
              {openingName ? <span className="open-name">Apertura: {openingName}</span> : null}
            </div>
          </>
        ) : null}

        {mode === 'menu' ? (
          <>
                        <nav className="side-nav" aria-label="Modo de juego">
              <button type="button" className={navTab === 'cpu' ? 'active' : ''} aria-pressed={navTab === 'cpu'} onClick={() => setNavTab('cpu')}><span className="ic"><svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8"/><path d="M9 9h6v6H9zM12 2v3M12 19v3M2 12h3M19 12h3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square"/></svg></span><span className="label">Computadora</span></button>
              <button type="button" className={navTab === 'online' ? 'active' : ''} aria-pressed={navTab === 'online'} onClick={() => setNavTab('online')}><span className="ic"><svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg></span><span className="label">Online</span></button>
              <button type="button" className={navTab === 'local' ? 'active' : ''} aria-pressed={navTab === 'local'} onClick={() => setNavTab('local')}><span className="ic"><PieceIcon piece={{ type: 'p', color: 'w' }} /></span><span className="label">Local</span></button>
              <button type="button" className={navTab === 'study' ? 'active' : ''} aria-pressed={navTab === 'study'} onClick={() => setNavTab('study')}><span className="ic"><svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h13v18H5zM5 7h13M9 12h6M9 16h6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" strokeLinejoin="miter"/></svg></span><span className="label">Estudio</span></button>
            </nav>

            {navTab === 'cpu' ? (
              <div className="side-section">
                <p className="tab-hint">Juegas con {cpuColor === 'w' ? 'blancas' : 'negras'}.</p>
                <div className="diff-row">{difficultyButtons}</div>
                <span className="side-label">Juegas con</span>
                <div className="diff-row">
                  <button type="button" className={'diff-btn' + (cpuColor === 'w' ? ' active' : '')} aria-pressed={cpuColor === 'w'} onClick={() => setCpuColor('w')}>Blancas</button>
                  <button type="button" className={'diff-btn' + (cpuColor === 'b' ? ' active' : '')} aria-pressed={cpuColor === 'b'} onClick={() => setCpuColor('b')}>Negras</button>
                </div>
                <button type="button" className="primary" onClick={startCpu}>Jugar</button>
              </div>
            ) : null}

            {navTab === 'online' ? (
              <div className="side-section">
                {apiBase ? (
          account ? (
            <div className="side-section account-box">
              <span className="side-label">Tu cuenta</span>
              <span>Hola, <strong>{account.name}</strong></span>
              <button type="button" onClick={logoutAccount}>Cerrar sesión</button>
            </div>
          ) : (
            <div className="side-section account-box">
              <span className="side-label">Tu cuenta · historial en la nube</span>
              <input type="text" placeholder="Usuario" aria-label="Usuario de la cuenta" autoComplete="username" maxLength={24} value={acctUser} onChange={(e) => setAcctUser(e.target.value)} />
              <input type="password" placeholder="Clave" aria-label="Clave de la cuenta" autoComplete="current-password" value={acctPass} onChange={(e) => setAcctPass(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submitAccount('login'); }} />
              <div className="row">
                <button type="button" onClick={() => submitAccount('login')}>Entrar</button>
                <button type="button" onClick={() => submitAccount('register')}>Crear cuenta</button>
              </div>
              {accountMsg ? <p className="tab-hint">{accountMsg}</p> : null}
            </div>
          )
        ) : null}

                        <label className="side-label" htmlFor="player-name">Tu nombre</label>
                <input
                  id="player-name" ref={nameInputRef} type="text" maxLength={24} autoComplete="name"
                  placeholder="Ej. Ana" value={playerName} aria-label="Tu nombre"
                  onChange={(e) => setPlayerName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && pendingAction) confirmName(); }}
                />
                {pendingAction ? (
                  <div className="side-section name-prompt">
                    <span className="side-label">{pendingAction.type === 'join' ? 'Te invitaron a una partida. ¿Cómo te llamas?' : 'Escribe tu nombre para crear la partida'}</span>
                    <button type="button" className="primary" onClick={confirmName}>{pendingAction.type === 'join' ? 'Entrar a la partida' : 'Crear partida'}</button>
                  </div>
                ) : null}
                <p className="tab-hint">Crea una partida y comparte el enlace de invitación con tu rival.</p>
                <p className="tab-hint">{relayUrlForPage() ? 'Esta dirección usa el servidor de partidas.' : 'Esta dirección usa conexión directa entre navegadores (PeerJS). Ambos jugadores deben abrir la misma dirección.'}</p>
                <button type="button" className="primary" onClick={() => createGame()}>Crear partida</button>
              </div>
            ) : null}

            {navTab === 'study' ? (
              <div className="side-section">
                <p className="tab-hint">Jugadas maestras explicadas: reproduce la línea en el tablero y explora libremente.</p>
                <button type="button" className="primary" onClick={loadPuzzle}>♟ Puzzle diario (mate en 1)</button>
                <button type="button" className="study-toggle" aria-expanded={showStudies} onClick={() => setShowStudies((v) => !v)}><span>Aperturas famosas</span><span>{showStudies ? '▾' : '▸'}</span></button>
                {showStudies ? STUDIES.map((s) => (
                  <button key={s.id} type="button" className="study-item" onClick={() => loadStudy(s)}>
                    <span className="study-item-title">{s.title}</span>
                    <span className="study-item-sub">{s.subtitle}</span>
                  </button>
                )) : null}
                <button type="button" className="study-toggle" aria-expanded={showGames} onClick={() => setShowGames((v) => !v)}><span>Partidas famosas</span><span>{showGames ? '▾' : '▸'}</span></button>
                {showGames ? GAMES.map((g) => (
                  <button key={g.id} type="button" className="study-item" onClick={() => loadStudy(g)}>
                    <span className="study-item-title">{g.title}</span>
                    <span className="study-item-sub">{g.subtitle} · {g.creator}</span>
                  </button>
                )) : null}
              </div>
            ) : null}

            {navTab === 'local' ? (
              <div className="side-section">
                <p className="tab-hint">Dos jugadores en este dispositivo, por turnos.</p>
                <button type="button" className="primary" onClick={playLocal}>Empezar (2 jugadores)</button>
              </div>
            ) : null}

            <button type="button" className="ghost-btn" aria-pressed={showArchive} onClick={() => setShowArchive((v) => !v)}>
              {showArchive ? 'Ocultar partidas' : 'Partidas terminadas'} ({archive.length})
            </button>
          </>
        ) : mode === 'study' ? (
          <>
            <nav className="side-nav" aria-label="Estudio">
              <button type="button" className="primary" onClick={togglePlay}><span className="ic">{playing ? '⏸' : '▶'}</span><span className="label">{playing ? 'Detener' : 'Reproducir línea'}</span></button>
              <button type="button" onClick={() => setPlaySpeedIdx((v) => (v + 1) % 3)}><span className="ic">⏱</span><span className="label">Velocidad: {playSpeedIdx === 0 ? 'Lenta' : playSpeedIdx === 2 ? 'Rápida' : 'Normal'}</span></button>
              <button type="button" disabled={!nextStudyMove || studyDeviated} onClick={stepForward}><span className="ic">▶</span>{nextStudyMove ? <PieceIcon piece={game.board[nextStudyMove.from.r][nextStudyMove.from.c]} /> : null}<span className="label">{studyDeviated ? 'Fuera de la línea' : nextStudyMove ? 'Siguiente: ' + notation(game, nextStudyMove) : studyPly >= currentStudy.moves.length ? 'Fin de la línea' : 'Fuera de la línea'}</span></button>
              <button type="button" disabled={ui.coords.length === 0} onClick={stepBack}><span className="ic">↩</span><span className="label">Anterior</span></button>
              <button type="button" onClick={() => loadStudy(currentStudy)}><span className="ic">↺</span><span className="label">Reiniciar estudio</span></button>
            </nav>
            <p className="tab-hint">{studyDeviated ? 'Saliste de la línea: sigue explorando libremente o reinicia el estudio.' : 'Jugada ' + studyPly + '/' + currentStudy.moves.length + ' — también puedes mover libremente.'}</p>
            <div className="side-section study-info">
              <span className="side-label">Estudio</span>
              <h2 className="study-title">{currentStudy.title}</h2>
              <p className="study-meta">{currentStudy.subtitle}</p>
              <p className="study-meta"><strong>{currentStudy.creator}</strong></p>
              <p className="study-text">{currentStudy.summary}</p>
              {currentStudy.paragraphs.map((p, i) => <p key={i} className="study-text">{p}</p>)}
              <span className="side-label">Ideas clave</span>
              <ul className="study-ideas">{currentStudy.ideas.map((idea, i) => <li key={i}>{idea}</li>)}</ul>
              <p className="study-text"><em>{currentStudy.trivia}</em></p>
            </div>
          </>
        ) : mode === 'puzzle' ? (
          <>
            <nav className="side-nav" aria-label="Puzzle diario">
              <button type="button" onClick={loadPuzzle}><span className="ic">♟</span><span className="label">Reiniciar puzzle</span></button>
            </nav>
            <p className="tab-hint">{puzzleSolved ? '¡Mate! Puzzle diario resuelto. Mañana habrá otro reto.' : puzzleWrong ? 'Esa no es el mate. Inténtalo de nuevo.' : 'Mate en 1: encuentra la jugada ganadora.'}</p>
          </>
        ) : (
          <nav className="side-nav" aria-label="Opciones de la partida">
            <button type="button" onClick={handleReset}><span className="ic">↺</span><span className="label">{mode === 'online' && isOnline && !outcome ? (rematchSent ? 'Revancha pedida…' : 'Pedir revancha') : 'Nueva partida'}</span></button>
            {(mode === 'cpu' || mode === 'local') && ui.history.length > 0 ? (
              <button type="button" onClick={undoMoves}><span className="ic">↶</span><span className="label">Deshacer jugada</span></button>
            ) : null}
            <button type="button" onClick={showHint}><span className="ic">💡</span>{hintMove && hintMove.piece ? <PieceIcon piece={hintMove.piece} /> : null}<span className="label">{hintMove ? 'Sugerencia: ' + hintMove.text : 'Sugerencia'}</span></button>
            <button type="button" onClick={() => setFlipped((f) => !f)}><span className="ic">⇕</span><span className="label">Girar tablero</span></button>
            {mode === 'online' && isOnline && !resignedBy ? (
              confirmResign ? (
                <div className="side-group">
                  <span className="label side-label">¿Terminar la partida? Perderás.</span>
                  <div className="row">
                    <button type="button" onClick={resignGame}>Sí, terminar</button>
                    <button type="button" onClick={() => setConfirmResign(false)}>Cancelar</button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirmResign(true)}><span className="ic">⚑</span><span className="label">Terminar partida</span></button>
              )
            ) : null}
            {mode === 'online' && isOnline && !outcome ? (
              drawOfferReceived ? (
                <div className="side-group">
                  <span className="label side-label">Tu rival ofrece tablas</span>
                  <div className="row">
                    <button type="button" onClick={acceptDraw}>Aceptar tablas</button>
                    <button type="button" onClick={declineDraw}>Rechazar</button>
                  </div>
                </div>
              ) : rematchReceived ? (
                <div className="side-group">
                  <span className="label side-label">¿Revancha?</span>
                  <div className="row">
                    <button type="button" onClick={acceptRematch}>Aceptar revancha</button>
                    <button type="button" onClick={declineRematch}>Rechazar</button>
                  </div>
                </div>
              ) : (
                <button type="button" disabled={drawOfferSent || game.turn !== myColor} onClick={offerDraw}><span className="ic">½</span><span className="label">{drawOfferSent ? 'Tablas ofrecidas…' : 'Ofrecer tablas'}</span></button>
              )
            ) : null}
            {mode === 'local' ? (
              <button type="button" onClick={toggleFullscreen}><span className="ic">⛶</span><span className="label">{nativeFs || focusMode ? 'Salir pantalla completa' : 'Pantalla completa'}</span></button>
            ) : null}
            {mode === 'cpu' ? (
              <div className="side-group">
                <span className="label side-label">Dificultad</span>
                <div className="diff-row">{difficultyButtons}</div>
              </div>
            ) : null}
            <button type="button" aria-pressed={showArchive} onClick={() => setShowArchive((v) => !v)}><span className="ic">▤</span><span className="label">Partidas ({archive.length})</span></button>
            </nav>
        )}

        {outcome ? (
          <div className="side-section analysis-box">
            <span className="side-label">Análisis</span>
            <div className="piece-legend" aria-label="Leyenda de piezas">
              {['p', 'n', 'b', 'r', 'q', 'k'].map((t) => (
                <span key={t}><PieceIcon piece={{ type: t, color: 'w' }} />{PIECE_NAMES[t]}</span>
              ))}
            </div>
            {analysis && analysis.gameId === gameId ? (
              analysis.rows.length === 0 ? (
                <p className="tab-hint">Sin jugadas para analizar.</p>
              ) : (
                <>
                  <p className="analysis-summary">{analysisSummary(analysis.rows)}</p>
                  {previewPly != null ? (
                    <button type="button" className="ghost-btn" onClick={exitPreview}>Volver a la posición final ({previewPly}/{analysis.rows.length})</button>
                  ) : null}
                  <ol className="analysis-list">
                    {analysis.rows.map((row, i) => (
                      <li key={i}>
                        <button type="button" className={'analysis-row-btn' + (previewPly === i + 1 ? ' active' : '')} aria-pressed={previewPly === i + 1} onClick={() => jumpToPly(i + 1)}>
                          {row.piece ? <PieceIcon piece={row.piece} /> : null}
                          <span>{i + 1}. {row.notation}</span>
                          <span className={'analysis-label ' + row.label.toLowerCase().replace(/á/g, 'a').replace(/ó/g, 'o').replace(/ /g, '-')}>{row.label}{row.loss ? ' −' + row.loss : ''}</span>
                          {row.bestNotation ? <span className="analysis-best">mejor: {row.bestNotation}</span> : null}
                        </button>
                      </li>
                    ))}
                  </ol>
                </>
              )
            ) : (
              <button type="button" className="primary" onClick={runAnalysis} disabled={analysing}>{analysing ? (analysisProgress || 'Analizando…') : 'Analizar partida'}</button>
            )}
          </div>
        ) : null}

        {mode === 'online' && roomCode ? (
          <div className="side-section room-code-box">
            <span className="label side-label">Envía este enlace a tu rival</span>
            <span className="invite-link">{invitationLink(roomCode)}</span>
            <button type="button" onClick={copyCode}>Copiar enlace</button>
            <span className="tab-hint">Solo tiene que abrirlo para unirse: no necesita escribir nada.</span>
          </div>
        ) : null}

        {mode === 'menu' && savedGame && ui.history.length === 0 ? (
          <div className="save-box">
            <button type="button" className="save-toggle" aria-expanded={saveBoxOpen} onClick={() => setSaveBoxOpen((v) => !v)}>
              <span>💾 Guardada ({new Date(savedGame.savedAt).toLocaleString('es')}) — {savedGame.mode === 'cpu' ? 'computadora' : savedGame.mode === 'online' ? 'online' : 'local'}</span>
              <span>{saveBoxOpen ? '▾' : '▸'}</span>
            </button>
            {saveBoxOpen ? (
              <div className="save-actions">
                <button type="button" className="save-icon-btn save-continue" title="Continuar partida guardada" aria-label="Continuar partida guardada" onClick={continueSaved}>▶</button>
                <button type="button" className="save-icon-btn" title="Descartar partida guardada" aria-label="Descartar partida guardada" onClick={discardSaved}>✕</button>
              </div>
            ) : null}
          </div>
        ) : null}

        {ui.capturedByWhite.length > 0 || ui.capturedByBlack.length > 0 || materialDiff !== 0 ? (
          <div className="captured-box">
            <div><span className="label">Captura ♔: </span>{renderCaptured(ui.capturedByWhite)}</div>
            <div><span className="label">Captura ♚: </span>{renderCaptured(ui.capturedByBlack)}</div>
            {materialDiff !== 0 ? <div><span className="label">Ventaja: </span>{materialDiff > 0 ? 'blancas +' + materialDiff : 'negras +' + (-materialDiff)}</div> : null}
          </div>
        ) : null}

        {showArchive ? (
          <section className="archive" aria-label="Partidas terminadas">
            <div className="archive-head">
              <h2>Partidas terminadas</h2>
              <button type="button" onClick={() => setShowArchive(false)}>Cerrar</button>
            </div>
            {archive.length === 0 ? (
              <p className="tab-hint">Aún no hay partidas terminadas.</p>
            ) : (
              <ol className="archive-list">
                {[...archive].reverse().map((rec) => (
                  <li key={rec.id}>
                    <span className={'result ' + resultClass(rec)}>{resultLabel(rec)}</span>
                    <span className="meta">{recordModeLabel(rec)}{rec.whiteName ? ' · ' + rec.whiteName + ' vs ' + rec.blackName : ''} · {rec.movesTotal} jugadas · {new Date(rec.endedAt).toLocaleString('es')}</span>
                    <span className="movetext">{rec.movesText}</span>
                    <button type="button" aria-label="Borrar partida" onClick={() => deleteRecord(rec.id)}>✕</button>
                  </li>
                ))}
              </ol>
            )}
          </section>
        ) : null}
        <div className="side-utils">
        {!isStandalone ? (
          <div className="side-section install-box">
            <button type="button" className="install-btn" onClick={installApp}><span className="ic">⬇</span><span className="label">Agregar a pantalla de inicio</span></button>
            {showInstallHelp ? (
              <p className="install-help">
                {isIOS
                  ? 'En Safari: toca Compartir y luego «Agregar a pantalla de inicio».'
                  : 'En el menú del navegador (⋮), elige «Instalar aplicación» o «Agregar a pantalla de inicio».'}
              </p>
            ) : null}
          </div>
        ) : null}

        {apiBase ? (
          <div className="side-section install-box">
            <button type="button" className="install-btn" aria-pressed={reminderOn} onClick={toggleDailyReminder}><span className="ic">🔔</span><span className="label">{reminderOn ? 'Recordatorio diario: sí' : 'Recordatorio diario'}</span></button>
            {reminderOn ? <p className="install-help">Te avisaremos a las 19:00 para jugar tu partida diaria.</p> : null}
          </div>
        ) : null}

                </div>
        <footer className="side-footer">
          <a href="https://hugoandres.me" target="_blank" rel="noopener noreferrer">hugoandres.me</a>
        </footer>
      </aside>

      <section className="board-area">
        {view3d ? (
          <Suspense fallback={<div className="board3d-wrap board3d-loading">Cargando 3D…</div>}>
            <Board3D game={displayGame} flipped={flipped} selected={previewPly != null ? null : selected} legalMoves={effectiveSelectedMoves} checkSquare={displayCheck && displayKingPos ? displayKingPos : null} showCoords={mode === 'study'} lastMove={displayLastMove} hintMove={hintMove} onSquare={handleSquare} />
          </Suspense>
        ) : (
        <div className="board" role="grid" aria-label="Tablero de ajedrez" onKeyDown={onBoardKeyDown}>
          {rows.map((r) => cols.map((c) => {
            const piece = displayGame.board[r][c];
            const moveTo = effectiveSelectedMoves.find((m) => m.to.r === r && m.to.c === c);
            let className = 'square ' + ((r + c) % 2 === 0 ? 'light' : 'dark');
            if (selected && selected.r === r && selected.c === c) className += ' selected';
            if (moveTo) className += capturedPiece(displayGame, moveTo) ? ' capture' : ' legal';
            if (displayCheck && displayKingPos && displayKingPos.r === r && displayKingPos.c === c) className += ' in-check';
            if (displayLastMove && displayLastMove.from.r === r && displayLastMove.from.c === c) className += ' last-from';
            if (displayLastMove && displayLastMove.to.r === r && displayLastMove.to.c === c) className += ' last-to';
            if (hintMove && hintMove.from.r === r && hintMove.from.c === c) className += ' hint-from';
            if (hintMove && hintMove.to.r === r && hintMove.to.c === c) className += ' hint-to';
            return (
              <button
                key={sqName(r, c)} type="button" className={className} aria-label={sqName(r, c)}
                data-square-r={r} data-square-c={c}
                tabIndex={focusSquare.r === r && focusSquare.c === c ? 0 : -1}
                onFocus={() => setFocusSquare({ r, c })}
                onClick={() => handleSquare(r, c)}
              >
                {piece && !animations.some((a) => a.to.r === r && a.to.c === c) ? <PieceIcon piece={piece} /> : null}
                {mode === 'study' && r === (flipped ? 0 : 7) ? <span className="coord coord-file">{'abcdefgh'[c]}</span> : null}
                {mode === 'study' && c === (flipped ? 7 : 0) ? <span className="coord coord-rank">{8 - r}</span> : null}
              </button>
            );
          }))}
          {animations.map((a) => (
            <React.Fragment key={a.key}>
              {a.captured ? (
                <span className="captured-under" style={squareStyle(a.captured.at, flipped)}>
                  <PieceIcon piece={a.captured.piece} />
                </span>
              ) : null}
              <AnimatedPiece piece={a.piece} from={a.from} to={a.to} flipped={flipped} onDone={() => setAnimations((prev) => prev.filter((x) => x.key !== a.key))} />
            </React.Fragment>
          ))}
        </div>
        )}
        {mode === 'study' ? (
          <div className="playback-bar">
            <button type="button" aria-label="Jugada anterior" disabled={ui.coords.length === 0} onClick={stepBack}>↩</button>
            <button type="button" className="play-main" aria-label={playing ? 'Detener reproducción' : 'Reproducir línea'} onClick={togglePlay}>{playing ? '⏸' : '▶'}</button>
            <button type="button" aria-label="Jugada siguiente" disabled={!nextStudyMove || studyDeviated} onClick={stepForward}>↪</button>
            <span className="playback-label">{studyDeviated ? 'Fuera de la línea' : nextStudyMove ? notation(game, nextStudyMove) : studyPly >= currentStudy.moves.length ? 'Fin de la línea' : ''} · {studyPly}/{currentStudy.moves.length}</span>
            {currentStudy.annotations && currentStudy.annotations[studyPly] ? (
              <p className="playback-note"><strong>Jug {studyPly}:</strong> {currentStudy.annotations[studyPly]}</p>
            ) : null}
          </div>
        ) : null}
        <ol className="history" aria-label="Movimientos">{historyRows}</ol>
        <p className="board-footer"><a href="https://hugoandres.me" target="_blank" rel="noopener noreferrer">hugoandres.me</a></p>
      </section>

      {outcome && dismissedGameId !== gameId ? (
        <dialog ref={resultDialogRef} className="result-modal-native" aria-label={outcomeTitle} onCancel={() => setDismissedGameId(gameId)}>
          <div className="result-modal">
            <button type="button" className="result-close" aria-label="Cerrar" onClick={() => setDismissedGameId(gameId)}>✕</button>
            <h2 className={'result-title' + (outcomeKind === 'win' ? ' win' : outcomeKind === 'loss' ? ' loss' : '')}>{outcomeTitle}</h2>
            <p className="result-sub">{outcomeSub}</p>
            {sharePreview ? <img className="result-img" src={sharePreview} alt="Posición final de la partida" /> : null}
            <div className="result-actions">
              <button type="button" className="primary" onClick={playAgain}>Volver a jugar</button>
              <button type="button" onClick={shareResult}>Compartir</button>
            </div>
            {sharePreview ? (
              <a className="download-link" href={sharePreview} download="partida-final.png">Descargar imagen de la partida</a>
            ) : null}
          </div>
        </dialog>
      ) : null}
      <button type="button" className="fs-exit" onClick={exitFullscreen} aria-label="Salir pantalla completa">✕</button>
    </main>
  );
}

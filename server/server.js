// Servidor de partidas online: sirve dist/ y retransmite mensajes entre
// los dos jugadores de una sala (por código de 6 caracteres) vía WebSocket.
// Las salas y sus jugadas persisten en data/rooms.json: una partida puede
// cerrarse y reanudarse después entrando con el mismo código, incluso tras
// reiniciar el servidor. Cada jugador se identifica con un playerId guardado
// en su navegador (localStorage), así conserva su color al volver.
// Uso: npm run build && npm start   (PORT por defecto 3000)
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import * as webpush from 'web-push';

const here = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(here, '..', 'dist');
const dataDir = path.join(here, '..', 'data');
const roomsFile = path.join(dataDir, 'rooms.json');
const PORT = process.env.PORT || 3000;
const MAX_ROOM_AGE_MS = 30 * 24 * 3600 * 1000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

// --- Cuentas e historial en la nube (archivo JSON, sin BD ni proveedores) ---
const storeFile = path.join(dataDir, 'store.json');
let store = { users: [], games: [], sessions: {}, subscriptions: [] };
const loginAttempts = new Map();

function loadStore() {
  try {
    if (!fs.existsSync(storeFile)) return;
    const parsed = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
    if (Array.isArray(parsed.users)) store.users = parsed.users;
    if (Array.isArray(parsed.games)) store.games = parsed.games;
    if (parsed.sessions && typeof parsed.sessions === 'object') {
      // Solo claves hasheadas (sha256 hex = 64): las sesiones viejas en claro se descartan.
      store.sessions = Object.fromEntries(Object.entries(parsed.sessions).filter(([k]) => k.length === 64));
    }
    if (Array.isArray(parsed.subscriptions)) store.subscriptions = parsed.subscriptions;
  } catch (e) {
    console.error('No se pudo cargar store.json:', e.message);
  }
}
loadStore();

// Web Push (VAPID): sin claves en el entorno el recordatorio diario queda desactivado.
const VAPID_PUBLIC = process.env.VAPID_PUBLIC_KEY || '';
const VAPID_PRIVATE = process.env.VAPID_PRIVATE_KEY || '';
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:hola@hugoandres.me';
const pushEnabled = Boolean(VAPID_PUBLIC && VAPID_PRIVATE);
if (pushEnabled) {
  try { webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE); } catch (e) { console.error('VAPID inválido:', e.message); }
}

async function sendDueReminders() {
  if (!pushEnabled) return;
  const now = Date.now();
  for (const sub of [...store.subscriptions]) {
    const local = new Date(now - (sub.utcOffset || 0) * 60000);
    const day = local.toISOString().slice(0, 10);
    if (local.getUTCHours() !== sub.hour || local.getUTCMinutes() > 1 || sub.lastSentDay === day) continue;
    sub.lastSentDay = day;
    scheduleSaveStore();
    const payload = JSON.stringify({
      title: '♟ Ajedrez Minimalista',
      body: 'Tu partida diaria te espera. ¡A jugar!',
      url: 'https://hugotorreslinares.github.io/ajedrez-minimalista/',
      icon: './icon-192.png',
    });
    try {
      await webpush.sendNotification(sub.subscription, payload);
    } catch (err) {
      if (err.statusCode === 410) {
        store.subscriptions = store.subscriptions.filter((s) => s !== sub);
        scheduleSaveStore();
      } else {
        console.error('push falló:', err.message);
      }
    }
  }
}
setInterval(() => { sendDueReminders().catch(() => {}); }, 60000);

let storeTimer = null;
function scheduleSaveStore() {
  if (storeTimer) return;
  storeTimer = setTimeout(() => {
    storeTimer = null;
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      const tmp = storeFile + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(store, null, 2));
      fs.renameSync(tmp, storeFile);
    } catch (e) {
      console.error('No se pudo guardar store.json:', e.message);
    }
  }, 100);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password, stored) {
  const parts = String(stored || '').split(':');
  if (parts.length !== 2) return false;
  const candidate = crypto.scryptSync(password, parts[0], 64);
  const expected = Buffer.from(parts[1], 'hex');
  return expected.length === candidate.length && crypto.timingSafeEqual(expected, candidate);
}

function jsonRes(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 16384) req.destroy();
    });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

function tokenKey(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function authUser(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;
  const userId = store.sessions[tokenKey(token)];
  return store.users.find((u) => u.id === userId) || null;
}

async function handleApi(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  const url = new URL(req.url, 'http://localhost');
  const route = url.pathname;
  try {
    if (req.method === 'POST' && (route === '/api/register' || route === '/api/login')) {
      const body = await readBody(req);
      const name = String(body.name || '').trim();
      const password = String(body.password || '');
      if (name.length < 2 || name.length > 24) return jsonRes(res, 400, { error: 'El nombre debe tener entre 2 y 24 caracteres.' });
      if (route === '/api/register' && password.length < 6) return jsonRes(res, 400, { error: 'La clave debe tener al menos 6 caracteres.' });
      let user = store.users.find((u) => u.name.toLowerCase() === name.toLowerCase());
      if (route === '/api/register') {
        if (user) return jsonRes(res, 409, { error: 'Ese nombre ya está en uso. Prueba iniciar sesión.' });
        user = {
          id: 'u' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex'),
          name,
          pass: hashPassword(password),
          createdAt: Date.now(),
        };
        store.users.push(user);
      } else {
        const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local';
        const rateKey = ip + '|' + name.toLowerCase();
        const now = Date.now();
        const attempts = (loginAttempts.get(rateKey) || []).filter((t) => now - t < 300000);
        loginAttempts.set(rateKey, attempts);
        if (attempts.length >= 10) return jsonRes(res, 429, { error: 'Demasiados intentos. Espera unos minutos.' });
        if (!user || !verifyPassword(password, user.pass)) {
          attempts.push(now);
          loginAttempts.set(rateKey, attempts);
          return jsonRes(res, 401, { error: 'Usuario o clave incorrectos.' });
        }
        loginAttempts.delete(rateKey);
      }
      const token = crypto.randomBytes(24).toString('hex');
      store.sessions[tokenKey(token)] = user.id;
      scheduleSaveStore();
      return jsonRes(res, 200, { token, name: user.name });
    }

    if (req.method === 'GET' && route === '/api/push/vapid-public') {
      return jsonRes(res, 200, { publicKey: pushEnabled ? VAPID_PUBLIC : null });
    }

    if (req.method === 'POST' && route === '/api/push/subscribe') {
      const body = await readBody(req);
      if (!pushEnabled) return jsonRes(res, 503, { error: 'Las notificaciones no están configuradas en el servidor.' });
      const sub = body.subscription;
      if (!sub || typeof sub.endpoint !== 'string' || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) {
        return jsonRes(res, 400, { error: 'Suscripción inválida.' });
      }
      const hour = Number.isInteger(body.hour) && body.hour >= 0 && body.hour <= 23 ? body.hour : 19;
      const utcOffset = Number(body.utcOffset) || 0;
      const owner = authUser(req);
      const existing = store.subscriptions.find((s) => s.endpoint === sub.endpoint);
      if (existing) {
        existing.subscription = sub;
        existing.hour = hour;
        existing.utcOffset = utcOffset;
        existing.userId = owner ? owner.id : existing.userId || null;
      } else {
        store.subscriptions.push({ subscription: sub, hour, utcOffset, userId: owner ? owner.id : null, lastSentDay: null, createdAt: Date.now() });
      }
      scheduleSaveStore();
      return jsonRes(res, 200, { ok: true });
    }

    if (req.method === 'POST' && route === '/api/push/unsubscribe') {
      const body = await readBody(req);
      const endpoint = body.endpoint || (body.subscription && body.subscription.endpoint);
      store.subscriptions = store.subscriptions.filter((s) => s.endpoint !== endpoint);
      scheduleSaveStore();
      return jsonRes(res, 200, { ok: true });
    }

    const user = authUser(req);
    if (!user) return jsonRes(res, 401, { error: 'Sesión inválida. Inicia sesión de nuevo.' });

    if (req.method === 'GET' && route === '/api/me') return jsonRes(res, 200, { name: user.name });

    if (req.method === 'POST' && route === '/api/games') {
      const body = await readBody(req);
      const game = {
        id: 'g' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex'),
        userId: user.id,
        clientId: typeof body.clientId === 'string' ? body.clientId : null,
        signature: typeof body.signature === 'string' ? body.signature.slice(0, 500) : null,
        result: body.result,
        mode: body.mode || null,
        myColor: body.myColor || null,
        whiteName: body.whiteName || null,
        blackName: body.blackName || null,
        myName: body.myName || null,
        difficulty: body.difficulty || null,
        movesText: String(body.movesText || '').slice(0, 4000),
        movesTotal: Number(body.movesTotal) || 0,
        endedAt: body.endedAt || new Date().toISOString(),
        startedAt: body.startedAt || null,
      };
      store.games.push(game);
      const own = store.games.filter((g) => g.userId === user.id);
      if (own.length > 500) store.games = store.games.filter((g) => g.userId !== user.id || own.indexOf(g) >= own.length - 500);
      scheduleSaveStore();
      return jsonRes(res, 201, { game });
    }

    if (req.method === 'GET' && route === '/api/games') {
      const games = store.games.filter((g) => g.userId === user.id).reverse();
      return jsonRes(res, 200, { games });
    }

    if (req.method === 'DELETE' && route.startsWith('/api/games/')) {
      const id = decodeURIComponent(route.slice('/api/games/'.length));
      store.games = store.games.filter((g) => !(g.userId === user.id && (g.id === id || g.clientId === id)));
      scheduleSaveStore();
      return jsonRes(res, 200, { ok: true });
    }

    return jsonRes(res, 404, { error: 'Ruta no encontrada.' });
  } catch (e) {
    return jsonRes(res, 400, { error: 'Solicitud inválida.' });
  }
}

const server = http.createServer((req, res) => {
  if ((req.url || '').startsWith('/api/')) {
    handleApi(req, res).catch(() => { try { jsonRes(res, 500, { error: 'Error del servidor.' }); } catch (e) { /* noop */ } });
    return;
  }
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\//, '');
  const filePath = path.normalize(path.join(distDir, rel));
  if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 — ejecuta primero: npm run build');
    return;
  }
  if (rel === 'index.html') {
    const html = fs.readFileSync(filePath, 'utf8').replace('</head>', '<script>window.__RELAY_WS__ = "ws://" + window.location.host + "/ws";</script></head>');
    res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' });
    res.end(html);
    return;
  }
  const cacheControl = rel === 'sw.js' ? 'no-cache' : urlPath.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
  res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream', 'Cache-Control': cacheControl });
  fs.createReadStream(filePath).pipe(res);
});

const rooms = new Map(); // code -> sala con sockets + jugadas persistidas

function saveRooms() {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    const data = [...rooms.values()].map((r) => ({
      code: r.code, hostId: r.hostId, guestId: r.guestId,
      moves: r.moves, createdAt: r.createdAt, updatedAt: r.updatedAt,
    }));
    const tmp = roomsFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, roomsFile);
  } catch (e) {
    console.error('No se pudo guardar salas:', e.message);
  }
}

let saveTimer = null;
function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => { saveTimer = null; saveRooms(); }, 100);
}

function loadRooms() {
  try {
    if (!fs.existsSync(roomsFile)) return;
    const arr = JSON.parse(fs.readFileSync(roomsFile, 'utf8'));
    const cutoff = Date.now() - MAX_ROOM_AGE_MS;
    for (const r of arr) {
      if (!r.code || !r.updatedAt || r.updatedAt < cutoff) continue;
      rooms.set(r.code, {
        code: r.code, hostId: r.hostId || null, guestId: r.guestId || null,
        moves: Array.isArray(r.moves) ? r.moves : [],
        createdAt: r.createdAt || r.updatedAt, updatedAt: r.updatedAt,
        host: null, guest: null,
      });
    }
    if (rooms.size) console.log('Salas restauradas desde disco:', rooms.size);
  } catch (e) {
    console.error('No se pudieron cargar salas:', e.message);
  }
}
loadRooms();

const wss = new WebSocketServer({ server, path: '/ws' });

function send(ws, obj) {
  if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(obj));
}

wss.on('connection', (ws) => {
  ws.roomCode = null;
  ws.role = null;

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch (e) { return; }

    if (msg.action === 'create' && msg.code) {
      if (rooms.has(msg.code)) {
        send(ws, { action: 'error', message: 'Ese código ya está en uso. Crea otra partida.' });
        return;
      }
      const room = {
        code: msg.code, hostId: msg.playerId || null, guestId: null,
        moves: [], createdAt: Date.now(), updatedAt: Date.now(),
        host: ws, guest: null,
      };
      rooms.set(msg.code, room);
      ws.roomCode = msg.code;
      ws.role = 'host';
      send(ws, { action: 'created', code: msg.code, moves: room.moves });
      scheduleSave();
    } else if (msg.action === 'join' && msg.code) {
      const room = rooms.get(msg.code);
      if (!room) {
        send(ws, { action: 'error', message: 'Código no encontrado en este servidor. Revisa el código o pide a tu rival que abra exactamente esta misma dirección (URL).' });
        return;
      }
      const pid = msg.playerId || null;
      let role = null;
      if (pid && room.hostId === pid) role = 'host';
      else if (pid && room.guestId === pid) role = 'guest';
      else if (!room.guest) { role = 'guest'; room.guestId = pid; }
      else if (!room.host) { role = 'host'; room.hostId = pid; }
      else {
        send(ws, { action: 'error', message: 'Esa partida ya tiene rival.' });
        return;
      }
      const prev = room[role];
      if (prev && prev !== ws) { try { prev.close(); } catch (e) { /* ya cerrado */ } }
      room[role] = ws;
      room.updatedAt = Date.now();
      ws.roomCode = msg.code;
      ws.role = role;
      send(ws, { action: 'joined', color: role === 'host' ? 'w' : 'b', moves: room.moves });
      const other = role === 'host' ? room.guest : room.host;
      if (other) send(other, { action: role === 'guest' ? 'peer-joined' : 'peer-back', moves: room.moves });
      scheduleSave();
    } else if (msg.action === 'relay' && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      if (!room) return;
      // Persistir jugadas y reinicios para poder reanudar la partida.
      if (msg.data && msg.data.type === 'move' && msg.data.move) {
        room.moves.push(msg.data.move);
        room.updatedAt = Date.now();
        scheduleSave();
      } else if (msg.data && ['resign', 'draw-accept', 'rematch-accept'].includes(msg.data.type)) {
        room.moves = [];
        room.updatedAt = Date.now();
        scheduleSave();
      } else if (msg.data && msg.data.type === 'reset') {
        room.moves = [];
        room.updatedAt = Date.now();
        scheduleSave();
      }
      const other = ws.role === 'host' ? room.guest : room.host;
      send(other, { action: 'relay', data: msg.data });
    }
  });

  ws.on('close', () => {
    if (!ws.roomCode) return;
    const room = rooms.get(ws.roomCode);
    if (!room) return;
    if (room[ws.role] === ws) room[ws.role] = null;
    const other = ws.role === 'host' ? room.guest : room.host;
    if (other) send(other, { action: 'peer-left' });
    scheduleSave();
  });
});

server.listen(PORT, () => {
  console.log('Ajedrez online en http://localhost:' + PORT + ' (ws: /ws)');
});

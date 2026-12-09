// Servidor de partidas online: sirve dist/ y retransmite mensajes entre
// los dos jugadores de una sala (por código de 6 caracteres) vía WebSocket.
// Las salas y sus jugadas persisten en data/rooms.json: una partida puede
// cerrarse y reanudarse después entrando con el mismo código, incluso tras
// reiniciar el servidor. Cada jugador se identifica con un playerId guardado
// en su navegador (localStorage), así conserva su color al volver.
// Uso: npm run build && npm start   (PORT por defecto 3000)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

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

const server = http.createServer((req, res) => {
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
    res.writeHead(200, { 'Content-Type': MIME['.html'] });
    res.end(html);
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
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
      } else if (msg.data && msg.data.type === 'resign') {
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

// Servidor de partidas online: sirve dist/ y retransmite mensajes entre
// los dos jugadores de una sala (por código de 6 caracteres) vía WebSocket.
// Uso: npm run build && npm start   (PORT por defecto 3000)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const here = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(here, '..', 'dist');
const PORT = process.env.PORT || 3000;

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
  res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

const rooms = new Map(); // code -> { host, guest }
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
      rooms.set(msg.code, { host: ws, guest: null });
      ws.roomCode = msg.code;
      ws.role = 'host';
      send(ws, { action: 'created', code: msg.code });
    } else if (msg.action === 'join' && msg.code) {
      const room = rooms.get(msg.code);
      if (!room) {
        send(ws, { action: 'error', message: 'Código no encontrado. Revisa el código e intenta de nuevo.' });
        return;
      }
      if (room.guest) {
        send(ws, { action: 'error', message: 'Esa partida ya tiene rival.' });
        return;
      }
      room.guest = ws;
      ws.roomCode = msg.code;
      ws.role = 'guest';
      send(ws, { action: 'joined' });
      send(room.host, { action: 'peer-joined' });
    } else if (msg.action === 'relay' && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      if (!room) return;
      const other = ws.role === 'host' ? room.guest : room.host;
      send(other, { action: 'relay', data: msg.data });
    }
  });

  ws.on('close', () => {
    if (!ws.roomCode) return;
    const room = rooms.get(ws.roomCode);
    if (!room) return;
    if (ws.role === 'host') {
      rooms.delete(ws.roomCode);
      if (room.guest) send(room.guest, { action: 'peer-left' });
    } else if (ws.role === 'guest') {
      room.guest = null;
      send(room.host, { action: 'peer-left' });
    }
  });
});

server.listen(PORT, () => {
  console.log('Ajedrez online en http://localhost:' + PORT + ' (ws: /ws)');
});

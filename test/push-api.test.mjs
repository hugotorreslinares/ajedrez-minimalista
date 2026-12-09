import assert from 'node:assert';
import { spawn } from 'node:child_process';
import * as webpush from 'web-push';

const keys = webpush.generateVAPIDKeys();
const port = 3457;
const base = 'http://127.0.0.1:' + port;
const child = spawn(process.execPath, ['server/server.js'], {
  env: {
    ...process.env,
    PORT: String(port),
    VAPID_PUBLIC_KEY: keys.publicKey,
    VAPID_PRIVATE_KEY: keys.privateKey,
    VAPID_SUBJECT: 'mailto:test@example.com',
  },
  stdio: 'ignore',
});

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(base + '/api/push/vapid-public');
      if (r.ok) return r;
    } catch (e) { /* aun no */ }
    await new Promise((res) => setTimeout(res, 250));
  }
  throw new Error('server did not start');
}

try {
  const pubRes = await waitForServer();
  const pub = await pubRes.json();
  assert.strictEqual(pub.publicKey, keys.publicKey, 'public key exposed');
  const fakeSub = {
    endpoint: 'https://example.com/push/test-device-1',
    keys: { p256dh: 'a'.repeat(80), auth: 'b'.repeat(20) },
  };
  let r = await fetch(base + '/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription: fakeSub, hour: 19, utcOffset: 300 }),
  });
  assert.strictEqual(r.status, 200, 'subscribe ok');
  r = await fetch(base + '/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription: {} }),
  });
  assert.strictEqual(r.status, 400, 'invalid subscription rejected');
  r = await fetch(base + '/api/push/unsubscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint: fakeSub.endpoint }),
  });
  assert.strictEqual(r.status, 200, 'unsubscribe ok');
  console.log('ok: push api (vapid-public, subscribe, invalid rejected, unsubscribe)');
} finally {
  child.kill('SIGTERM');
}

// Genera un par de claves VAPID para notificaciones push.
// Uso: npm run push:keys   (luego guarda la privada como secreto, nunca en git)
import * as webpush from 'web-push';

const keys = webpush.generateVAPIDKeys();
console.log('VAPID_PUBLIC_KEY=' + keys.publicKey);
console.log('VAPID_PRIVATE_KEY=' + keys.privateKey);
console.log('# En Fly.io:  fly secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:tu@correo.com');

# Ajedrez minimalista (React)

Ajedrez en React + Vite, sin frameworks de estilos. Motor de reglas propio en src/engine.js (movimientos legales, jaque/mate/ahogado, triple repetición, regla de los 50 movimientos, material insuficiente, enroque, captura al paso, coronación a dama).

## Desarrollo

    npm install
    npm run dev        # desarrollo (Vite)
    npm test           # tests del motor
    npm run build      # genera dist/
    npm run preview    # sirve dist/ en :4173

## En local (2 jugadores, mismo dispositivo)

Abre la app y juega blancas y negras alternando turnos en el mismo tablero.

## Online con un rival (cualquier parte del mundo)

Dos transportes; la app elige automáticamente:

1. Servidor relay (WebSocket), recomendado si despliegas server/:

       npm run build
       npm start        # sirve dist/ + WebSocket de partidas en :3000

   En el puerto 3000 la app usa el relay del mismo origen. Válido también desplegado en Render/Railway/Fly (usa el PORT del entorno).

2. PeerJS (WebRTC, sin servidor), por defecto en la web estática (GitHub Pages): conexión directa navegador a navegador con STUN de Google. Requiere UDP permitido (navegadores normales sí; algunos navegadores integrados lo bloquean).

Para usar el relay desde GitHub Pages:

    VITE_RELAY_URL=wss://tu-servidor/ws npm run build

### Flujo de partida online

1. Cada jugador escribe su nombre en la pestaña Online (se guarda en su navegador y se pide solo la primera vez).
2. Jugador 1 pulsa «Crear partida»: se genera un enlace de invitación con el código en la URL (?code=XXXXXX) y puede copiarlo con un botón.
3. Jugador 2 abre ese enlace en otra parte del mundo: si aún no tiene nombre guardado se lo pide una vez («¿Cómo te llamas?» → «Entrar a la partida») y entra automáticamente, sin teclear el código. Los nombres se intercambian al conectar y se muestran junto a los relojes («blancas vs negras»).
4. Jugador 1 es blancas; jugador 2, negras (su tablero se gira solo). Cada jugada se sincroniza en tiempo real y «Nueva partida» reinicia para ambos. El botón «Terminar partida» (con confirmación) rinde al jugador que lo pulsa: gana su rival, el resultado queda en el archivo identificado por los nombres de ambos, la URL pierde el código de la sala y ambos vuelven al menú principal, libres para crear otra partida o usar otro modo. «Ofrecer tablas» propone un empate que el rival acepta o rechaza desde el sidebar, y «Pedir revancha» solo reinicia cuando el rival acepta (sin consentimiento no se resetea al rival).

## GitHub Pages

El repo trae .github/workflows/pages.yml: al subir a main, Actions compila y publica dist/. Sin relay configurado, el online funciona vía PeerJS.

## Vercel (alternativa a GitHub Pages)

La web se puede desplegar en Vercel igual que en GitHub Pages: importa el repo, framework Vite, build npm run build, output dist (ya viene en vercel.json). El modo online por PeerJS funciona sin configurar nada.

Matiz importante: Vercel no puede correr el servidor relay como proceso persistente (sus funciones son serverless y el disco es efimero), asi que las cuentas en la nube y el relay WebSocket siguen necesitando el servidor Node desplegado en un host con disco persistente (Fly.io, un VPS, tu propio equipo). Cuando tengas esa URL publica, agrega en Vercel Settings Environment Variables: VITE_RELAY_URL=wss://tu-servidor/ws y la web de Vercel tendra cuentas y relay igual que en local. Alternativa todo-en-Vercel: mover la API de cuentas a funciones serverless mas una BD serverless (Neon/KV), mas piezas que mantener a cambio de un solo proveedor.

## Contra la computadora

Elige dificultad (Fácil, Normal o Difícil) y pulsa «Contra la computadora». Juegas con blancas; la computadora responde con negras tras una breve pausa. La dificultad se puede cambiar en cualquier momento con los botones Fácil/Normal/Difícil del panel.

- Fácil: mira 1 jugada y a menudo juega al azar (50%) — ideal para empezar.
- Normal: profundidad 2 con poda alpha-beta.
- Difícil: profundidad 3 con poda alpha-beta y ordenación de capturas (respuesta típica < 1 s).

Elige jugar con blancas o negras, deshaz tu última jugada (en CPU deshace también la respuesta de la computadora) y activa/desactiva el sonido de jugadas, capturas, jaque y fin de partida (WebAudio, sin archivos). El motor evalúa material y posición (caballos al centro, peones que avanzan, torre en columna abierta, rey en esquina...). La evaluación y búsqueda viven en src/engine.js (evaluate, findBestMove).

## Partidas terminadas

El botón «Partidas terminadas» abre el archivo de partidas acabadas (guardado en localStorage). Cada partida que termina en mate o tablas se archiva sola con su resultado — Ganada / Perdida / Empate desde tu perspectiva en CPU y Online, o «Ganan blancas/negras» en local — junto a modo, dificultad, número de jugadas, fecha y notación completa. Cada registro se puede borrar con ✕.

## Reloj, sidebar y tablero a toda pantalla

Toda la navegación vive en un sidebar lateral colapsable: en escritorio se contrae a un riel de iconos (208px ↔ 54px); en móvil es un cajón oculto que se abre con el botón ☰. El sidebar contiene el título y turno, los relojes de blancas y negras (corre el de quien tiene el turno; se guardan con la partida), los modos de juego, todas las opciones de partida (nueva, girar, pantalla completa en local, dificultad, partidas terminadas, menú principal), el código online para compartir, las capturadas y el archivo. El tablero ocupa todo el espacio restante (ancho o alto disponible, siempre cuadrado) y la interfaz usa esquinas rectas y botones pequeños.

## Recordatorio diario (push en movil)

Si la app esta agregada a la pantalla de inicio en iPhone (iOS 16.4+ soporta Web Push en PWAs instaladas; en pestanas de Safari no), el boton Recordatorio diario del sidebar (solo movil) pide permiso y suscribe el dispositivo. El servidor envia un aviso a las 19:00 hora local de cada suscriptor usando Web Push/VAPID.

- Genera tus claves una sola vez: npm run push:keys — guarda la privada como secreto del servidor (Fly: fly secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:tu@correo.com), nunca en git.
- Endpoints: GET /api/push/vapid-public, POST /api/push/subscribe, POST /api/push/unsubscribe (las suscripciones viven en data/store.json).
- Requiere servidor desplegado con HTTPS publico (Fly/VPS): desde GitHub Pages apunta con VITE_RELAY_URL=wss://tu-servidor/ws. Sin claves VAPID en el servidor, el boton avisa que no esta configurado.

## Cuentas e historial en la nube (sin proveedores)

La forma más ligera de persistencia no local para este proyecto: **cuentas propias servidas por el mismo servidor relay** — sin Google/Amazon OAuth, sin base de datos externa ni dependencias nuevas.

- Usuarios en `data/store.json` del servidor (mismo archivo que las salas): nombre + clave con hash `scrypt` (Node, sin librerías) y token de sesión aleatorio.
- API: `POST /api/register`, `POST /api/login`, `GET /api/games`, `POST /api/games` (con token). Al iniciar sesión, el archivo local de partidas se sube y se fusiona con el historial en la nube; cada partida nueva se sincroniza automáticamente. Cerrar sesión no borra el archivo local.
- La sección «Tu cuenta» solo aparece cuando la dirección que abres usa el servidor relay (local o desplegado). En GitHub Pages sin servidor configurado, el historial queda solo local.
- Coste: $0 en tu máquina o en un VPS barato (Hetzner/Fly.io con disco persistente). Ojo: en hosts gratuitos con disco efímero (p. ej. Render free) `data/` puede perderse al reiniciar — usa disco persistente o respalda `data/store.json`.

## SEO

El <head> de index.html incluye título y descripción optimizados, canonical, robots, Open Graph completo (título, descripción, URL, imagen 1200x630 con dimensiones y alt), Twitter Card, favicons por tamaño y datos estructurados JSON-LD (WebSite + WebApplication + Person). La raíz pública incluye robots.txt y sitemap.xml.

- Las URLs canónicas y OG apuntan a https://hugotorreslinares.github.io/ajedrez-minimalista/ — si despliegas en otro dominio (Vercel o dominio propio), actualiza canonical, og:url, og:image, el sitemap y el JSON-LD a ese dominio.
- Google Search Console: agrega la propiedad de la URL, verifica con el método que prefieras (si es por etiqueta meta, pasa el token y se agrega al head), y envía el sitemap.xml. Facebook: usa Sharing Debugger para refrescar la vista previa tras cambiar las etiquetas OG.

## Estudio

Pestaña Estudio en el menú: cinco líneas maestras (Apertura Italiana, Siciliana Najdorf, Defensa Francesa, Gambito Evans y Gambito de Dama Aceptado) en src/studies.js, cada una con autor/origen, explicación, ideas clave y una curiosidad. Se reproducen jugada a jugada desde el sidebar (siguiente/anterior/reiniciar) y desde cualquier posición puedes seguir explorando libremente. El test del motor valida que todas las líneas sean legales. La misma pestaña incluye tres Partidas famosas reproducibles (Ópera de Morphy, Inmortal de Anderssen y del Siglo de Fischer–Byrne) en src/games.js, con anotaciones en las jugadas clave y validación de cada línea hasta el mate final en los tests. La pestaña incluye además el Puzzle diario (mate en 1 generado deterministicamente por fecha en src/puzzles.js, con feedback si juegas otra jugada) y la reproducción automática con botón play/pausa y velocidades.

## Guardar y continuar después

- Autosave en localStorage: cada jugada se guarda en tu navegador; al volver, la app ofrece «Continuar» o «Descartar» la partida guardada. Ideal para partidas locales en el mismo dispositivo. Limitación: vive solo en ese navegador/dispositivo.
- Online con relay: el servidor persiste cada sala y sus jugadas en data/rooms.json. Si cierras la app, vuelve entrando con el mismo código de partida (conservas tu color gracias a tu playerId en localStorage) y la posición se restaura en ambos lados. Las salas se conservan 30 días.

## API key

Si añades una clave: guárdala en .env (está en .gitignore; plantilla en .env.example). Nunca en el código del navegador, todo lo visible al cliente es público. Para secretos de verdad, usa server/ como proxy.

## Archivos

- index.html — entrada Vite
- src/main.jsx — bootstrap React
- src/App.jsx — UI y partidas online (PeerJS/relay)
- src/engine.js — reglas puras
- src/styles.css — estilos
- server/server.js — relay WebSocket + estático
- test/engine.test.js — tests (npm test)

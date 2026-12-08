# Ajedrez minimalista (React)

Ajedrez en React + Vite, sin frameworks de estilos. Motor de reglas propio en src/engine.js (movimientos legales, jaque/mate/ahogado, enroque, captura al paso, coronación a dama).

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

1. Jugador 1 pulsa «Crear partida online» y recibe un código de 6 caracteres (queda en la URL ?code=XXXXXX).
2. Jugador 2 abre la misma URL en otra parte del mundo, escribe el código y pulsa «Unirse a partida».
3. Jugador 1 es blancas; jugador 2, negras (su tablero se gira solo). Cada jugada se sincroniza en tiempo real y «Nueva partida» reinicia para ambos.

## GitHub Pages

El repo trae .github/workflows/pages.yml: al subir a main, Actions compila y publica dist/. Sin relay configurado, el online funciona vía PeerJS.

## Contra la computadora

Elige dificultad (Fácil, Normal o Difícil) y pulsa «Contra la computadora». Juegas con blancas; la computadora responde con negras tras una breve pausa. La dificultad se puede cambiar en cualquier momento con los botones Fácil/Normal/Difícil del panel.

- Fácil: mira 1 jugada y a menudo juega al azar (50%) — ideal para empezar.
- Normal: profundidad 2 con poda alpha-beta.
- Difícil: profundidad 3 con poda alpha-beta y ordenación de capturas (respuesta típica < 1 s).

El motor evalúa material y posición (caballos al centro, peones que avanzan, torre en columna abierta, rey en esquina...). La evaluación y búsqueda viven en src/engine.js (evaluate, findBestMove).

## Partidas terminadas

El botón «Partidas terminadas» abre el archivo de partidas acabadas (guardado en localStorage). Cada partida que termina en mate o tablas se archiva sola con su resultado — Ganada / Perdida / Empate desde tu perspectiva en CPU y Online, o «Ganan blancas/negras» en local — junto a modo, dificultad, número de jugadas, fecha y notación completa. Cada registro se puede borrar con ✕.

## Reloj y menú en partida

Durante la partida solo se ven la cabecera con el turno, una barra fina con los relojes de blancas y negras (corre el reloj de quien tiene el turno; se guarda junto con la partida) y el tablero ocupando casi toda la pantalla. Todas las opciones — nueva partida, girar tablero, pantalla completa en local, dificultad contra la CPU, partidas terminadas y volver al menú principal — están dentro del botón «☰ Menú» (arriba a la derecha), oculto por defecto.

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

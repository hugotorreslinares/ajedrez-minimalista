// Estudios de aperturas maestras: cada jugada es [desde, hasta] en coordenadas.
export const STUDIES = [
  {
    id: 'italiana',
    title: 'Apertura Italiana (Giuoco Piano)',
    subtitle: 'e4 e5 · Cf3 Cc6 · Ac4',
    creator: 'Registrada en el manuscrito de Gotinga (~1490); popularizada por Gioachino Greco en el siglo XVII',
    moves: [['e2', 'e4'], ['e7', 'e5'], ['g1', 'f3'], ['b8', 'c6'], ['f1', 'c4'], ['f8', 'c5'], ['c2', 'c3'], ['g8', 'f6'], ['d2', 'd3']],
    summary: 'La apertura registrada más antigua que se conserva jugada a jugada: blancas desarrollan rápido y presionan el punto débil f7 sin comprometer el centro.',
    paragraphs: [
      'La idea es clásica: peón central e4, Cf3 y Ac4 apuntando a f7, el eslabón más débil del campo negro (solo lo defiende el rey).',
      'Negras responde Ac5 (Giuoco Piano, «juego tranquilo») y prepara c3 y d4 para romper el centro con apoyo mutuo. Si en vez de eso captura en d4, la partida se vuelve táctica (Gambito Evans).',
    ],
    ideas: [
      'f7 solo lo defiende el rey: es el talón de Aquiles de las negras',
      'c3 + d4 abren el centro con ventaja de desarrollo',
      'Tranquilo no es pasivo: es presión acumulada desarrollándose',
    ],
    trivia: 'El manuscrito de Gotinga (~1490) ya la estudia con análisis sorprendentemente modernos.',
  },
  {
    id: 'siciliana',
    title: 'Defensa Siciliana · Variante Najdorf',
    subtitle: 'e4 c5 · Cf3 d6 · d4 cxd4 · Cxd4 a6',
    creator: 'La Siciliana se analiza desde Giulio Cesare Polerio (1594); la variante es de Miguel Najdorf (años 40)',
    moves: [['e2', 'e4'], ['c7', 'c5'], ['g1', 'f3'], ['d7', 'd6'], ['d2', 'd4'], ['c5', 'd4'], ['f3', 'd4'], ['g8', 'f6'], ['b1', 'c3'], ['a7', 'a6']],
    summary: 'Las negras no defienden e5 como en la Italiana: desequilibran el centro con c5 y luchan por d4 con piezas, aceptando temporales desventajas de espacio.',
    paragraphs: [
      'Tras c5, si d4 cxd4 sigue Cxd4, el peón negro queda en d4 (detrás del caballo) y las negras tienen mayoría de peones en el flanco de dama a cambio de un peón central cedido.',
      'La jugada a6 (la «Najdorf») controla la casilla b5 y prepara ...e5 para expulsar al caballo de d4. Es una de las defensas más estudiadas y peligrosas contra 1.e4.',
    ],
    ideas: [
      'La lucha es por la casilla d4, no por defender e5',
      'Mayoría de peones en el flanco de dama contra el peón central blanco aislado',
      'a6 + ...e5 es la receta clásica para desafiar al caballo de d4',
    ],
    trivia: 'Cuenta la anécdota que Najdorf, detenido en Buenos Aires en 1939, jugó sus partidas por correspondencia transmitidas en código desde la cárcel.',
  },
  {
    id: 'francesa',
    title: 'Defensa Francesa',
    subtitle: 'e4 e6 · d4 d5 · Cc3 Cf6 · e5',
    creator: 'Nombrada por el match por correspondencia Londres–París de 1834, donde el equipo francés la empleó',
    moves: [['e2', 'e4'], ['e7', 'e6'], ['d2', 'd4'], ['d7', 'd5'], ['b1', 'c3'], ['g8', 'f6'], ['e4', 'e5'], ['f6', 'd7']],
    summary: 'Las negras construyen una cadena de peones e6+d5 que desafía el centro blanco; si blancas avanza e5, la cadena se bloquea y la lucha pasa al flanco de dama.',
    paragraphs: [
      'Los peones e6 y d5 forman una cadena: se defienden entre sí y atacan e4. Blancas gana espacio con e5, pero su peón avanzado queda cortado de sus compañeros.',
      'La ruptura negra es ...c5: ataca la base de la cadena (d4) y abre líneas para el alfil oscuro y la torre.',
    ],
    ideas: [
      'La cadena d5+e6 se defiende mutuamente; se ataca por su base (c5 contra d4)',
      'e5 gana espacio pero fija el centro: jugar en el flanco de dama',
      'Problema crónico negro: sacar el alfil de c8 (vía b7 o d7)',
    ],
    trivia: 'Su primera gran vitrina fue el match por correo Londres–París de 1834, ganado por los franceses.',
  },
  {
    id: 'evans',
    title: 'Gambito Evans',
    subtitle: 'e4 e5 · Cf3 Cc6 · Ac4 Ac5 · b4',
    creator: 'William Davies Evans, capitán de barco galés (Londres, años 1820)',
    moves: [['e2', 'e4'], ['e7', 'e5'], ['g1', 'f3'], ['b8', 'c6'], ['f1', 'c4'], ['f8', 'c5'], ['b2', 'b4'], ['c5', 'b4'], ['c2', 'c3']],
    summary: 'Blancas sacrifica el peón de b4 para distraer al alfil de c5, abrir la columna b y ganar tiempos de desarrollo contra un rey aún en el centro.',
    paragraphs: [
      'Si el alfil acepta en b4, c3 lo ataca y además prepara d4 con Cb3 apuntando a f7. Si el alfil retrocede a a5, blancas ha ganado un tiempo y la pareja de alfiles sin pagar peón.',
      'Es el gambito de ataque por excelencia del siglo XIX: tiempo de desarrollo a cambio de material, con el rey negro expuesto en el centro.',
    ],
    ideas: [
      'El peón de b4 es cebo: o se gana un tiempo o se abre la columna b',
      'c3 + d4 rompe el centro antes de que las negras se enroquen',
      'El ataque va contra f7 y contra el rey aún sin mover',
    ],
    trivia: 'Evans era capitán del correo marítimo entre Irlanda y Liverpool y un asiduo de los clubes de ajedrez de Londres.',
  },
  {
    id: 'gambito-dama',
    title: 'Gambito de Dama Aceptado',
    subtitle: 'd4 d5 · c4 dxc4 · Cf3 Cf6 · e3',
    creator: 'Analizado desde el siglo XIX; popularizado por Steinitz y Lasker',
    moves: [['d2', 'd4'], ['d7', 'd5'], ['c2', 'c4'], ['d5', 'c4'], ['g1', 'f3'], ['g8', 'f6'], ['e2', 'e3'], ['e7', 'e6'], ['f1', 'c4']],
    summary: 'Blancas ofrece el peón de c4 para desviar al peón de d5 del centro y recuperarlo desarrollándose, quedando con mejor centro y pareja de alfiles.',
    paragraphs: [
      'Si las negras aceptan (dxc4), blancas juega e3 y recupera el peón con el alfil en c4, presionando f7 con desarrollo completo. El peón negro de c4 resulta difícil de defender a la larga.',
      'Si las negras declinan (…e6), la partida se vuelve posicional: blancas mantiene el centro ideal d4+e4 y presiona en el flanco de dama.',
    ],
    ideas: [
      'El «gambito» no busca ataque inmediato: busca centro y desarrollo',
      'e3 + Ac4 recupera el peón con ventaja de desarrollo',
      'En la versión declinada, la tensión d4/e4 contra d5/e6 manda',
    ],
    trivia: 'Pese al nombre, la dama no tiene nada que ver: el cebo es el peón de c4, vecino de la dama blanca.',
  },
];
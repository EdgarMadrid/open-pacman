// game.js
// Estado y reglas. Depende de globals de maze.js: MAZE, TUNNEL_ROW,
// PACMAN_START, GHOST_STARTS.

const DIRS = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};
const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };

const PACMAN_SPEED = 0.125; // 1/8 celda/frame -> alinea cada 8 frames
const GHOST_SPEED = 0.1;    // 1/10 celda/frame

const HUNT_TIME = 7;    // segundos en caza antes de scatter
const SCATTER_TIME = 5; // segundos en scatter antes de volver a cazar
const FRIGHT_TIME = 10; // segundos de modo asustado
const FRIGHT_PAC_SPEED = 0.15;
const FRIGHT_GHOST_SPEED = 0.05;
const FRIGHT_CHAIN = [ 200, 400, 800, 1600 ];
// Esquina de scatter por fantasma (mismo orden que GHOST_STARTS).
const SCATTER_CORNERS = [
  { x: 25, y: 1 }, // esquina superior derecha  (agresivo)
  { x: 2, y: 1 }, // esquina superior izquierda (emboscador)
  { x: 25, y: 29 }, // esquina inferior derecha  (erratico)
  { x: 2, y: 29 }, // esquina inferior izquierda (patrullero)
];

// Crea una partida nueva. Copia MAZE (pristino) a game.grid para poder comer
// dots sin destruir el original, y reiniciar.
function createGame() {
  const grid = MAZE.map( ( row ) => row.slice() );
  // La celda de inicio de Pacman arranca sin dot.
  grid[ PACMAN_START.y ][ PACMAN_START.x ] = 0;

  let dots = 0;
  for ( const row of grid ) for ( const v of row ) if ( v === 2 || v === 4 ) dots++;

  return {
    state: 'start',
    score: 0,
    lives: 3,
    dotsRemaining: dots,
    grid,
    frightTimer: 0,
    frightChain: 0,
    pacman: {
      x: PACMAN_START.x,
      y: PACMAN_START.y,
      dir: 'left',
      nextDir: null,
      speed: PACMAN_SPEED,
    },
    ghosts: GHOST_STARTS.map( ( g, i ) => ( {
      x: g.x,
      y: g.y,
      dir: 'up',
      speed: GHOST_SPEED,
      kind: g.kind,
      color: g.color,
      scatterTimer: HUNT_TIME + i * 2, // desfasado 2s entre fantasmas
      inScatter: false,
      releaseDelay: ( i + 1 ) * 2,
      releaseTimer: 0,
      patrolTimer: 0,
      patrolIdx: 0,
      fright: false,
      eaten: false,
      waiting: false,
    } ) ),
  };
}

function aligned( v ) {
  return Math.abs( v - Math.round( v ) ) < 1e-3;
}

// Una celda es muro para el actor dado?
//   pacman: bloqueado por pared (1) y puerta (3)
//   ghost:  bloqueado solo por pared (1)
function isWall( grid, x, y, actor, dir ) {
  if ( y < 0 || y >= grid.length ) return true;
  if ( x < 0 || x >= grid[ 0 ].length ) return true;
  const v = grid[ y ][ x ];
  if ( v === 1 ) return true;
  if ( v === 3 ) {
    // Puerta pen: bloquea a pacman. A ghosts solo al salir (up);
    // los ojos (eaten) pueden cruzarla en ambas direcciones.
    if ( actor === 'pacman' ) return true;
    if ( actor === 'eye' ) return false;
    return dir !== 'up';
  }
  return false;
}

// Puede el actor avanzar desde (x,y) en la direccion dir?
function canMove( grid, x, y, dir, actor ) {
  const d = DIRS[ dir ];
  if ( !d ) return false;
  const tx = x + d.x;
  const ty = y + d.y;
  // Tunel: salir por un borde en la fila del tunel siempre es valido.
  if ( ty === TUNNEL_ROW && ( tx < 0 || tx >= grid[ 0 ].length ) ) return true;
  return !isWall( grid, tx, ty, actor, dir );
}

function wrapTunnel( a, width ) {
  if ( Math.round( a.y ) === TUNNEL_ROW ) {
    if ( a.x < 0 ) a.x += width;
    else if ( a.x >= width ) a.x -= width;
  }
}

function movePacman( game ) {
  const p = game.pacman;
  const grid = game.grid;
  const width = grid[ 0 ].length;
  let dist = p.speed;

  // Avanzar por tramos, deteniendose en cada frontera de celda para girar,
  // comer y chequear muros (necesario con velocidades que no dividen 1).
  while ( dist > 1e-9 ) {
    if ( aligned( p.x ) && aligned( p.y ) ) {
      p.x = Math.round( p.x );
      p.y = Math.round( p.y );

      // Aplicar giro pendiente si es posible.
      if ( p.nextDir && canMove( grid, p.x, p.y, p.nextDir, 'pacman' ) ) {
        p.dir = p.nextDir;
        p.nextDir = null;
      }
      // Comer dot o pellet.
      const tile = grid[ p.y ][ p.x ];
      if ( tile === 2 ) {
        grid[ p.y ][ p.x ] = 0;
        game.score += 10;
        game.dotsRemaining--;
      } else if ( tile === 4 ) {
        grid[ p.y ][ p.x ] = 0;
        game.score += 50;
        game.dotsRemaining--;
        // Activar modo asustado: timer y cadena se reinician.
        game.frightTimer = FRIGHT_TIME;
        game.frightChain = 0;
        game.ghosts.forEach( ( g ) => {
          if ( !g.eaten ) {
            g.fright = true;
            g.speed = FRIGHT_GHOST_SPEED;
          }
        } );
        game.pacman.speed = FRIGHT_PAC_SPEED;
      }
      // Si no puede seguir, se detiene en la celda.
      if ( !canMove( grid, p.x, p.y, p.dir, 'pacman' ) ) return;
    }

    const d = DIRS[ p.dir ];
    const pos = d.x !== 0 ? p.x : p.y;
    const forward = ( d.x || d.y ) > 0;
    const boundary = forward
      ? Math.floor( pos + 1e-6 ) + 1
      : Math.ceil( pos - 1e-6 ) - 1;
    const step = Math.min( dist, Math.abs( boundary - pos ) );
    if ( d.x !== 0 ) p.x += d.x * step;
    else p.y += d.y * step;
    wrapTunnel( p, width );
    dist -= step;
  }
}

// Direccion que minimiza Manhattan hacia (tx,ty), sin reversion salvo callejon.
function bestDir( g, choices, tx, ty ) {
  let best = choices[ 0 ];
  let bestDist = Infinity;
  for ( const dir of choices ) {
    const d = DIRS[ dir ];
    const dist = Math.abs( g.x + d.x - tx ) + Math.abs( g.y + d.y - ty );
    if ( dist < bestDist ) {
      bestDist = dist;
      best = dir;
    }
  }
  return best;
}

// Puntos de patrulla del cuadrante propio (2 celdas centrales por fantasma).
const PATROL_POINTS = [
  [ { x: 19, y: 5 }, { x: 21, y: 5 } ], // agresivo    (cuadrante sup. der.)
  [ { x: 6, y: 5 }, { x: 8, y: 5 } ], // emboscador  (cuadrante sup. izq.)
  [ { x: 19, y: 29 }, { x: 21, y: 29 } ], // erratico    (cuadrante inf. der.)
  [ { x: 6, y: 29 }, { x: 8, y: 29 } ], // patrullero  (cuadrante inf. izq.)
];
const PATROL_INTERVAL = 5; // segundos por punto de patrulla

// Campo de distancias BFS desde el interior de la pen (13,13) para los ojos.
// Estático: los muros no cambian. La puerta (3) es transitable para los ojos.
let EYE_DIST = null;
function buildEyeDist() {
  const H = MAZE.length;
  const W = MAZE[ 0 ].length;
  const dist = Array.from( { length: H }, () => new Array( W ).fill( Infinity ) );
  const queue = [ [ 13, 13 ] ];
  dist[ 13 ][ 13 ] = 0;
  while ( queue.length ) {
    const [ x, y ] = queue.shift();
    for ( const d of Object.values( DIRS ) ) {
      let nx = x + d.x;
      const ny = y + d.y;
      if ( ny === TUNNEL_ROW ) nx = ( nx + W ) % W; // tunel con wrap
      if ( ny < 0 || ny >= H || nx < 0 || nx >= W ) continue;
      if ( MAZE[ ny ][ nx ] === 1 ) continue;
      if ( dist[ ny ][ nx ] !== Infinity ) continue;
      dist[ ny ][ nx ] = dist[ y ][ x ] + 1;
      queue.push( [ nx, ny ] );
    }
  }
  return dist;
}

function decideGhost( game, g ) {
  const grid = game.grid;
  const p = game.pacman;
  const idx = game.ghosts.indexOf( g );
  const actor = g.eaten ? 'eye' : 'ghost';

  const options = Object.keys( DIRS ).filter(
    ( dir ) => dir !== OPPOSITE[ g.dir ] && canMove( grid, g.x, g.y, dir, actor )
  );
  // Sin salida (callejon): permitir el giro de 180.
  const choices = options.length ? options : [ '' + OPPOSITE[ g.dir ] ];

  const px = Math.round( p.x );
  const py = Math.round( p.y );

  // Dentro de la pen: navegar hacia la puerta (cols 13-14, fila 12).
  const gx = Math.round( g.x );
  const gy = Math.round( g.y );
  if ( gy >= 13 && gy <= 15 && gx >= 11 && gx <= 16 ) {
    // Ojo que llego: navegar a su posicion inicial y ahi esperar.
    if ( g.eaten ) {
      const home = GHOST_STARTS[ idx ];
      if ( gx === home.x && gy === home.y ) {
        g.eaten = false;
        g.fright = false;
        g.speed = GHOST_SPEED;
        g.waiting = true;
        return;
      }
      g.dir = bestDir( g, choices, home.x, home.y );
      return;
    }
    if ( ( gx === 13 || gx === 14 ) && canMove( grid, gx, gy, 'up', 'ghost' ) ) {
      g.dir = 'up';
    } else {
      const toward = gx <= 13 ? 'right' : 'left';
      if ( canMove( grid, gx, gy, toward, 'ghost' ) ) g.dir = toward;
      else g.dir = choices[ 0 ];
    }
    return;
  }

  // Comido (ojos): seguir el gradiente BFS hacia el interior de la pen.
  // Los ojos pueden revertir libremente (evita ciclos del greedy).
  if ( g.eaten ) {
    if ( !EYE_DIST ) EYE_DIST = buildEyeDist();
    let best = null;
    let bestDist = Infinity;
    for ( const dir of Object.keys( DIRS ) ) {
      if ( !canMove( grid, g.x, g.y, dir, 'eye' ) ) continue;
      const nx = Math.round( g.x ) + DIRS[ dir ].x;
      const ny = Math.round( g.y ) + DIRS[ dir ].y;
      const nd = EYE_DIST[ ny ] ? EYE_DIST[ ny ][ nx ] : Infinity;
      if ( nd < bestDist ) {
        bestDist = nd;
        best = dir;
      }
    }
    g.dir = best || choices[ 0 ];
    return;
  }

  // Asustado: huir - maximizar Manhattan a Pacman (prioridad sobre scatter/kind).
  if ( g.fright && !g.eaten ) {
    let best = choices[ 0 ];
    let bestDist = -Infinity;
    for ( const dir of choices ) {
      const d = DIRS[ dir ];
      const dist = Math.abs( g.x + d.x - px ) + Math.abs( g.y + d.y - py );
      if ( dist > bestDist ) {
        bestDist = dist;
        best = dir;
      }
    }
    g.dir = best;
    return;
  }

  // Scatter: Manhattan hacia la esquina propia.
  if ( g.inScatter ) {
    const c = SCATTER_CORNERS[ idx ];
    g.dir = bestDir( g, choices, c.x, c.y );
    return;
  }

  if ( g.kind === 'agresivo' ) {
    g.dir = bestDir( g, choices, px, py );
  } else if ( g.kind === 'emboscador' ) {
    // Apunta 4 casillas delante de Pacman segun su direccion.
    const look = DIRS[ p.nextDir || p.dir ];
    let tx = px + look.x * 4;
    let ty = py + look.y * 4;
    // Punto en pared: degradar a caza directa.
    if ( isWall( grid, tx, ty, 'ghost' ) ) {
      tx = px;
      ty = py;
    }
    g.dir = bestDir( g, choices, tx, ty );
  } else if ( g.kind === 'erratico' ) {
    // 40% caza directa, 60% aleatorio.
    if ( Math.random() < 0.4 ) g.dir = bestDir( g, choices, px, py );
    else g.dir = choices[ Math.floor( Math.random() * choices.length ) ];
  } else if ( g.kind === 'patrullero' ) {
    // Caza solo si Pacman entra en su cuadrante.
    const corner = SCATTER_CORNERS[ idx ];
    const qx = corner.x < 14 ? 0 : 1;
    const qy = corner.y < 15 ? 0 : 1;
    const inQuadrant = ( px < 14 ? 0 : 1 ) === qx && ( py < 15 ? 0 : 1 ) === qy;
    if ( inQuadrant ) {
      g.dir = bestDir( g, choices, px, py );
    } else {
      const pts = PATROL_POINTS[ idx ];
      const point = pts[ g.patrolIdx ];
      g.dir = bestDir( g, choices, point.x, point.y );
    }
  }
}

function moveGhost( game, g ) {
  const grid = game.grid;
  const width = grid[ 0 ].length;

  // Bloqueado en la pen hasta cumplir su retraso de salida.
  if ( g.releaseTimer < g.releaseDelay ) return;

  // Ojo renacido: espera en la pen hasta que termine el asustado.
  if ( g.waiting ) {
    if ( game.frightTimer <= 0 ) g.waiting = false;
    else return;
  }

  let dist = g.speed;
  // Avanzar por tramos hasta cada frontera de celda: con fase fraccional
  // (comido a mitad de celda) el paso 0.1 puede no alinear nunca jamas.
  while ( dist > 1e-9 ) {
    if ( aligned( g.x ) && aligned( g.y ) ) {
      g.x = Math.round( g.x );
      g.y = Math.round( g.y );
      decideGhost( game, g );
      if ( !canMove( grid, g.x, g.y, g.dir, g.eaten ? 'eye' : 'ghost' ) ) return;
    }
    const d = DIRS[ g.dir ];
    const pos = d.x !== 0 ? g.x : g.y;
    const forward = ( d.x || d.y ) > 0;
    const boundary = forward
      ? Math.floor( pos + 1e-6 ) + 1
      : Math.ceil( pos - 1e-6 ) - 1;
    const step = Math.min( dist, Math.abs( boundary - pos ) );
    if ( d.x !== 0 ) g.x += d.x * step;
    else g.y += d.y * step;
    wrapTunnel( g, width );
    dist -= step;
  }
}

function resetPositions( game ) {
  const p = game.pacman;
  p.x = PACMAN_START.x;
  p.y = PACMAN_START.y;
  p.dir = 'left';
  p.nextDir = null;
  p.speed = PACMAN_SPEED;
  // Perder vida cancela el modo asustado.
  game.frightTimer = 0;
  game.ghosts.forEach( ( g, i ) => {
    g.x = GHOST_STARTS[ i ].x;
    g.y = GHOST_STARTS[ i ].y;
    g.dir = 'up';
    g.speed = GHOST_SPEED;
    g.fright = false;
    g.eaten = false;
    g.waiting = false;
    g.scatterTimer = HUNT_TIME + i * 2;
    g.inScatter = false;
    g.releaseTimer = 0;
    g.patrolTimer = 0;
    g.patrolIdx = 0;
  } );
}

function collides( a, b ) {
  return Math.abs( a.x - b.x ) < 0.5 && Math.abs( a.y - b.y ) < 0.5;
}

function update( game, dt ) {
  game.time = ( game.time || 0 ) + dt;

  // Modo asustado: decrementar timer y restaurar al acabar.
  if ( game.frightTimer > 0 ) {
    game.frightTimer -= dt;
    if ( game.frightTimer <= 0 ) {
      game.frightTimer = 0;
      game.pacman.speed = PACMAN_SPEED;
      game.ghosts.forEach( ( g ) => {
        if ( !g.eaten ) {
          g.fright = false;
          g.speed = GHOST_SPEED;
        }
        g.waiting = false; // renacer y salir del pen
      } );
    }
  }

  game.ghosts.forEach( ( g ) => {
    g.releaseTimer += dt;
    if ( g.releaseTimer >= g.releaseDelay ) {
      g.scatterTimer -= dt;
      if ( g.scatterTimer <= 0 ) {
        g.inScatter = !g.inScatter;
        g.scatterTimer = g.inScatter ? SCATTER_TIME : HUNT_TIME;
      }
      // Rotacion de punto de patrulla del cuadrante.
      if ( g.kind === 'patrullero' && !g.inScatter ) {
        g.patrolTimer += dt;
        if ( g.patrolTimer >= PATROL_INTERVAL ) {
          g.patrolTimer = 0;
          g.patrolIdx = 1 - g.patrolIdx;
        }
      }
    }
  } );
  movePacman( game );
  game.ghosts.forEach( ( g ) => moveGhost( game, g ) );

  for ( const g of game.ghosts ) {
    if ( !collides( game.pacman, g ) ) continue;
    if ( g.eaten ) continue;
    if ( g.fright ) {
      // Comer fantasma asustado: puntos en cadena.
      game.score += FRIGHT_CHAIN[ game.frightChain ];
      game.frightChain = Math.min( game.frightChain + 1, FRIGHT_CHAIN.length - 1 );
      g.eaten = true;
      g.fright = false;
      g.speed = GHOST_SPEED;
      // Inversion inmediata (clasico): evita entrar por inercia a un muro.
      g.dir = OPPOSITE[ g.dir ];
      continue;
    }
    game.lives--;
    if ( game.lives <= 0 ) {
      game.state = 'lost';
      return;
    }
    resetPositions( game );
    break;
  }

  if ( game.dotsRemaining <= 0 ) game.state = 'won';
}

window.createGame = createGame;
window.update = update;
window.DIRS = DIRS;

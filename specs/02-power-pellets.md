# SPEC 02 — Power pellets en las 4 esquinas y modo asustado

> **Estado:** Implemented
> **Depende de:** SPEC 01
> **Fecha:** 2026-12-05
> **Objetivo:** Añadir un power pellet en cada esquina transitable del maze que, al comérselo, activa 10s de modo asustado: fantasmas azules que huyen, se pueden comer con puntos escalonados y sus ojos vuelven a la pen.

## Alcance

**Incluye:**

- Tile nuevo `4` (carácter `'o'` en `MAZE_STR`) = power pellet, en las 4 esquinas transitables: (1,1), (26,1), (1,29), (26,29). Sustituye el dot existente en esas celdas.
- Al comerlo: modo asustado global de 10s para los 4 fantasmas (los que estén fuera y dentro de la pen por igual).
- Fantasmas asustados: azul `#2121ff` (parpadeo a blanco los últimos 2s), huyen (maximizan Manhattan a Pac-Man), velocidad reducida a la mitad (`0.05`).
- Pac-Man acelera a `0.15` durante el asustado.
- Comer fantasma asustado: 200 / 400 / 800 / 1600 pts (cadena dentro del mismo asustado; se reinicia con cada pellet). El fantasma se convierte en "ojos" que vuelven a la pen a velocidad normal (`0.1`), renace y sale de nuevo por la puerta.
- Comer un segundo pellet durante el asustado reinicia el timer a 10s y la cadena de puntos a 200.
- Pellet vale 50 pts.
- Los tiles `4` cuentan para la condición de victoria (`dotsRemaining` incluye pellets).
- Fin del asustado: fantasmas vuelven a su color, su comportamiento previo (scatter/caza) y velocidad `0.1` sin reversión.

**Fuera del alcance:**

- Fruta bonus, vidas extra o niveles múltiples.
- Sonido / audio.
- Cambios a las personalidades del SPEC 01 (solo se superpone el modo asustado).
- Persistencia o marcador histórico.

## Modelo de datos

```js
// src/js/maze.js — filas 1 y 29: el primer y último dot pasan a 'o'
'#o............##............o#', // 1
'#o............##............o#', // 29
// parseTile: 'o' -> 4
// Ojo: los tiles 4 son transitables como los dots (isWall sin cambio).

// src/js/game.js — estado del modo asustado (global a la partida)
const FRIGHT_TIME = 10;         // segundos de modo asustado
const FRIGHT_PAC_SPEED = 0.15;  // velocidad de Pacman asustando
const FRIGHT_GHOST_SPEED = 0.05;
const FRIGHT_CHAIN = [ 200, 400, 800, 1600 ];

// game.frightTimer  — segundos restantes de asustado (0 = inactivo)
// game.frightChain  — índice del siguiente valor de FRIGHT_CHAIN
// Por fantasma:
// g.eaten — false normal | true = "ojos" volviendo a la pen

// grid inicial: v === 4 se cuenta como pellet en el conteo de dotsRemaining.
```

Convenciones: coordenadas en celdas (x, y). Tiempos en segundos con el delta de `main.js`. Tile 4 = pellet, transitable por ambos actores, no muro.

## Comportamientos

- **Activación:** al comer tile `4`: +50 pts, `frightTimer = 10`, `frightChain = 0`, todos los fantasmas no comidos entran en asustado (`g.fright = true`, velocidad `FRIGHT_GHOST_SPEED`).
- **Huida:** en `decideGhost`, si el fantasma está asustado, elige la dirección que **maximiza** distancia Manhattan a Pac-Man (mismo filtro de no-reversión/callejón que ya existe). Las personalidades del SPEC 01 quedan suspendidas.
- **Colisión durante asustado:** fantasma asustado y no comido → comido: pts `FRIGHT_CHAIN[frightChain]` (con `frightChain++`), `g.eaten = true`, dibujar como ojos, velocidad `0.1`, objetivo: puerta de la pen (13-14, 12). Al llegar al interior de la pen: `g.eaten = false`, `g.fright = false`, sale de inmediato con la navegación de pen existente.
- **Colisión con fantasma no asustado** (o comido no cuenta): pierde vida, `resetPositions` — que limpia el estado asustado (timer a 0, fantasmas normales).
- **Parpadeo:** con `frightTimer < 2`, alternar azul/blanco cada 0.25s (usar `frame` o `game.time`).
- **Fin:** `frightTimer <= 0` → fantasmas recuperan color, velocidad `0.1` y lógica de SPEC 01. Un fantasma comido que no llegó aún termina de volver igualmente.

## Plan de implementación

1. En `maze.js`: cambiar los 4 dots de esquina por `'o'` y `parseTile` → `4`. Verificación: cargar página, ver el pellet renderizado (aún como dot grande o genérico) y el juego jugable.
2. En `render.js`: dibujar tile `4` como círculo grande (r ≈ 6px) con parpadeo por `frame`. Verificación: los 4 pellets parpadean en las esquinas.
3. En `game.js`: en `createGame`/conteo inicial, contar tiles `2` **y** `4` en `dotsRemaining`; en `movePacman`, comer tile `4` → +50 pts y activar asustado (`frightTimer`, `frightChain`, marcar fantasmas). Verificación: comer pellet sube el score 50 y, de momento, no cambia a los fantasmas.
4. En `game.js`: estado asustado por fantasma (`g.fright`, `g.eaten`), velocidades (`pacman.speed = 0.15` durante asustado, vuelta a `0.125`), timer global en `update` con reinicio al re-comer. Verificación: fantasmas azules y lentos 10s, Pac-Man más rápido, segundo pellet reinicia.
5. En `game.js`: huida en `decideGhost` (maximizar Manhattan) con prioridad sobre kind/scatter. Verificación: los 4 huyen de Pac-Man.
6. En `game.js` + `render.js`: comer fantasma (colisión branch: si `g.fright && !g.eaten` → puntos en cadena, `eaten = true`), ojos dibujados (solo blancos con pupilas), retorno a la pen, renacer y salida. Si colisión con asustado ya comido o fantasma normal → vida perdida como hoy. Verificación: comer los 4 escalona 200/400/800/1600 y cada uno vuelve como ojos.
7. Verificación final manual: partida completa con consola limpia; victoria al comer todos los dots y pellets.

## Criterios de aceptación

- [ ] Hay 1 pellet grande y parpadeante en cada una de las 4 esquinas: (1,1), (26,1), (1,29), (26,29).
- [ ] Comer un pellet suma 50 pts y activa 10s de asustado: los 4 fantasmas se ven azules y huyen de Pac-Man.
- [ ] Durante el asustado Pac-Man se mueve visiblemente más rápido y los fantasmas más lento.
- [ ] Los últimos 2s los fantasmas parpadean azul/blanco, avisando del fin.
- [ ] Comer fantasma asustado da 200, luego 400, 800 y 1600 dentro del mismo asustado; un pellet nuevo reinicia la cadena.
- [ ] El fantasma comido se ve como ojos, regresa a la pen, renace y vuelve a salir.
- [ ] Tocar un fantasma no asustado sigue costando una vida.
- [ ] Comer un pellet mientras dura el asustado reinicia el timer a 10s.
- [ ] Al acabar el asustado, los fantasmas recuperan color, velocidad y personalidad del SPEC 01.
- [ ] La partida se gana comiendo todos los dots y pellets; reinicio restaura todo.
- [ ] El juego carga sin errores en consola.

## Decisiones

- **Sí:** tile nuevo `4` (`'o'`). Mantiene dots intactos y `isWall`/`canMove` sin tocar (el 4 no es muro por defecto).
- **Sí:** asustado completo con puntos escalonados y ojos. Elegido por el usuario.
- **Sí:** 10s de duración (no el clásico 8s). Elegido por el usuario.
- **Sí:** Pac-Man acelera a 0.15 durante el asustado. Elegido por el usuario.
- **Sí:** cadena de puntos se reinicia con cada pellet nuevo (comportamiento arcade). Elegido por el usuario.
- **Sí:** el asustado se cancela al perder una vida (`resetPositions`). Más simple; evita fantasmas azules durante el respawn.
- **No:** cada fantasma con su propio timer de asustado. Global a la partida es el comportamiento clásico y más simple.

## Riesgos

| Riesgo                                                                         | Mitigación                                                                                           |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | --- | ------- |
| Fantasmas asustados atrapados en bucles al maximizar Manhattan                 | Usar el mismo filtro de no-reversión + callejón que `bestDir`; en callejón se invierte igual.        |
| Comer 2+ fantasmas en el mismo frame: colisión secuencial duplica puntos       | Evaluar colisiones fantasma a fantasma en orden y marcar `eaten` antes de la siguiente comprobación. |
| Fantasma comido dentro de la pen al terminar el asustado puede quedar atascado | La navegación de pen existente en `decideGhost` ya lo saca por la puerta; no requiere cambio.        |
| `dotsRemaining` descontado doble si el tile 4 entra en dos conteos             | Un unico conteo en `createGame` que suma `=== 2                                                      |     | === 4`. |

## Lo que **no** está en este spec

- Fruta bonus y vidas extra.
- Audio.
- Niveles multiples o dificultad progresiva.

Cada uno de esos, si aterriza, va en su propio spec.

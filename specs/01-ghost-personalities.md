# SPEC 01 — Cuatro fantasmas con personalidades propias

> **Estado:** Approved
> **Depende de:** ninguna
> **Fecha:** 2026-12-05
> **Objetivo:** Reemplazar los 2 fantasmas actuales por 4, cada uno con comportamiento, color, esquina de scatter y tiempo de salida propios.

## Alcance

**Incluye:**

- Cuatro fantasmas con IA distinta: `agresivo` (rojo), `emboscador` (rosa), `erratico` (cyan), `patrullero` (naranja).
- Modo scatter por fantasma con temporizador individual: alterna entre su personalidad y volver a su esquina.
- Color distinto por fantasma dibujado en `render.js`.
- Salida escalonada de la pen: 2s / 4s / 6s / 8s desde el inicio de la partida (el agresivo sale primero).
- El fantasma `agresivo` mantiene caza directa tipo Blinky: elige la dirección que minimiza la distancia Manhattan a Pac-Man (misma heurística que el actual `hunter`).

**Fuera del alcance (para futuros specs):**

- Modo asustado / power pellets (no existen en el maze actual).
- Cambio de velocidad por fantasma (todos usan `speed` actual 0.1).
- Niveles múltiples o dificultad progresiva.
- Fantasmas que se sincronicen entre sí (oleadas globales).

## Modelo de datos

```js
// src/js/maze.js — GHOST_STARTS pasa de 2 a 4 entradas
const GHOST_STARTS = [
  { x: 13, y: 14, kind: "agresivo", color: "#ff0000" }, // pen
  { x: 14, y: 14, kind: "emboscador", color: "#ffb8ff" }, // pen
  { x: 13, y: 15, kind: "erratico", color: "#00ffff" }, // pen
  { x: 14, y: 15, kind: "patrullero", color: "#ffb851" }, // pen
];

// src/js/game.js — cada fantasma lleva su temporizador de scatter
// y su esquina asignada (índice en SCATTER_CORNERS)
const SCATTER_CORNERS = [
  { x: 25, y: 1 }, // esquina superior derecha  (agresivo)
  { x: 2, y: 1 }, // esquina superior izquierda (emboscador)
  { x: 25, y: 29 }, // esquina inferior derecha   (erratico)
  { x: 2, y: 29 }, // esquina inferior izquierda (patrullero)
];

// Por fantasma:
// g.scatterTimer  — segundos restantes en el modo actual
// g.inScatter     — booleano, true = yendo a su esquina
// g.releaseDelay  — segundos de salida de pen (2, 4, 6, 8)
```

Convenciones: coordenadas en celdas (x, y), origen arriba-izquierda. Tiempos en segundos, medidos con el delta del bucle de `main.js`.

## Comportamientos (IA)

Cada fantasma decide dirección en `decideGhost` según su `kind`, salvo cuando `g.inScatter === true` (entonces usa la heurística Manhattan hacia su esquina de `SCATTER_CORNERS`):

1. **`agresivo`** — Caza directa: minimiza distancia Manhattan a Pac-Man. Es la lógica actual del `hunter`, renombrada.
2. **`emboscador`** — Apunta a la celda situada 4 casillas delante de Pac-Man según su dirección actual (si `nextDir` está fijada, usa `nextDir`). Minimiza Manhattan hacia ese punto.
3. **`erratico`** — Tira un dado: 40% de las decisiones usa la heurística de caza directa; el 60% restante elige dirección aleatoria.
4. **`patrullero`** — Defiende un cuadrante fijo (el cuadrante de su esquina). Si Pac-Man está dentro de su cuadrante, caza directa hacia él; si no, patrulla: minimiza Manhattan a un punto de patrulla que rota entre las 2 celdas centrales de su cuadrante cada 5s.

## Plan de implementación

1. En `maze.js`: rellenar `GHOST_STARTS` con 4 entradas (kind + color). Los 4 dentro de la pen. Verificación manual: cargar la página, ver 4 fantasmas con sus colores (aún comportándose con la lógica vieja).
2. En `render.js`: dibujar cada fantasma con `g.color` en vez de un color fijo. Verificación: los 4 colores visibles.
3. En `game.js`: añadir `SCATTER_CORNERS`, `inScatter`, `scatterTimer` y `releaseDelay` a los fantasmas en `createGame` / `resetPositions`. Verificación: el juego sigue funcionando sin scatter activo.
4. En `game.js`: lógica de salida de pen — fantasma bloqueado dentro de la pen hasta que `game.time >= g.releaseDelay`; a partir de ahí sale por la puerta. Verificación: los fantasmas salen escalonados a los 2/4/6/8s.
5. En `game.js`: alternancia scatter — temporizador individual de 7s caza / 5s scatter por fantasma (valores desfasados en el arranque: el primero empieza en caza, los siguientes con `scatterTimer` adelantado 2s entre sí). Verificación: se observa a cada fantasma irse a su esquina y volver.
6. En `game.js`: implementar las 4 IA en `decideGhost` según `kind` (agresivo, emboscador, erratico, patrullero), reemplazando el branch `hunter`/`random`. Verificación manual: jugar 2-3 partidas y distinguir claramente los 4 comportamientos.

## Criterios de aceptación

- [ ] Hay 4 fantasmas en pantalla y salen de la pen a los 2s, 4s, 6s y 8s del inicio.
- [ ] Cada fantasma tiene color propio: rojo, rosa, cyan, naranja.
- [ ] El rojo persigue directamente a Pac-Man de forma continua y predecible.
- [ ] El rosa apunta por delante de Pac-Man: corta caminos y se cruza con él, no lo sigue por detrás.
- [ ] El cyan alterna tramos de caza y de deambular aleatorio.
- [ ] El naranja persigue solo cuando Pac-Man entra en su cuadrante; si no, patrulla lejos de Pac-Man.
- [ ] Cada fantasma abandona la persecución y va a su esquina en tramos regulares (scatter visible).
- [ ] Al reiniciar la partida, los 4 fantasmas vuelven a la pen y repiten la salida escalonada.
- [ ] El juego carga sin errores en consola.

## Decisiones

- **Sí:** temporizador de scatter individual por fantasma. Da desincronización natural sin un reloj global; elegido por el usuario.
- **Sí:** personalidades originales (no los 4 clásicos arcade). Elegido por el usuario.
- **Sí:** caza directa del agresivo vía Manhattan, sin ventaja de velocidad. Mantiene equilibrado el juego.
- **Sí:** colores tipo arcade como identidad visual inmediata, aunque los comportamientos sean propios.
- **No:** modo asustado/power pellets. Fuera de alcance; requiere otro spec (tiles + estados fantasma).
- **No:** velocidad mayor para el agresivo. El usuario prefirió caza directa clásica.
- **No:** scatter global en oleadas. Descartado por la elección de temporizador individual.

## Riesgos

| Riesgo                                                                                      | Mitigación                                                                                                        |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 4 fantasmas simultáneos hacen la partida imposible                                          | El scatter individual (7s caza / 5s scatter) da ventanas de respiro; ajustar en juego tras primera prueba manual. |
| `emboscador` targeting +4 celdas puede apuntar a una pared (Pac-Man mira a pared)           | Si el punto objetivo cae en pared, usar la posición de Pac-Man como objetivo y degradar a caza directa.           |
| Salida de pen escalonada puede bloquear fantasmas si la puerta solo deja pasar a los ghosts | La puerta (tile 3) ya permite paso a ghosts en `canMove`; no requiere cambio.                                     |

## Lo que **no** está en este spec

- Power pellets y modo asustado (otro spec si aterriza).
- Velocidades distintas por fantasma.
- Niveles, dificultad progresiva o vidas.
- Multiplayer o versión móvil.

Cada uno de esos, si aterriza, va en su propio spec.

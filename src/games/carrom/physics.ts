import type { CarromColor, CarromPiece, PocketEvent, SimulateResult } from './types';

export const BOARD_SIZE = 800;
export const BOARD_MARGIN = 52;
export const BOARD_MIN = BOARD_MARGIN;
export const BOARD_MAX = BOARD_SIZE - BOARD_MARGIN;
export const BOARD_CENTER = 400;

export const PIECE_RADIUS = 16;
export const STRIKER_RADIUS = 20;
export const POCKET_RADIUS = 27;

export const BASELINE_OFFSET = 108; // Distance from inner playing rail
export const BASELINE_END_MARGIN = 132; // End circles at 52+132=184 and 748-132=616
export const BASELINE_MIN = BOARD_MIN + BASELINE_END_MARGIN; // 184
export const BASELINE_MAX = BOARD_MAX - BASELINE_END_MARGIN; // 616
export const BASELINE_BOTTOM_Y = BOARD_MAX - BASELINE_OFFSET; // 640
export const BASELINE_TOP_Y = BOARD_MIN + BASELINE_OFFSET; // 160
export const BASELINE_RIGHT_X = BOARD_MAX - BASELINE_OFFSET; // 640
export const BASELINE_LEFT_X = BOARD_MIN + BASELINE_OFFSET; // 160

export const MAX_SHOT_SPEED = 1520;
export const JUMP_BOARD_SPEED = 1490;

export const POCKETS: ReadonlyArray<{ id: 0 | 1 | 2 | 3; x: number; y: number }> = [
  { id: 0, x: BOARD_MIN + 26, y: BOARD_MIN + 26 }, // Top-left
  { id: 1, x: BOARD_MAX - 26, y: BOARD_MIN + 26 }, // Top-right
  { id: 2, x: BOARD_MIN + 26, y: BOARD_MAX - 26 }, // Bottom-left
  { id: 3, x: BOARD_MAX - 26, y: BOARD_MAX - 26 }, // Bottom-right
];

export interface BaselineZone {
  axis: 'x' | 'y';
  fixedCoord: number;
  minCoord: number;
  maxCoord: number;
  aimDirY: number;
  aimDirX: number;
}

export function getBaselineForSlot(slot: number, playerCount: 2 | 4): BaselineZone {
  if (playerCount === 2) {
    if (slot === 1) {
      return {
        axis: 'x',
        fixedCoord: BASELINE_BOTTOM_Y,
        minCoord: BASELINE_MIN,
        maxCoord: BASELINE_MAX,
        aimDirX: 0,
        aimDirY: -1,
      };
    }
    return {
      axis: 'x',
      fixedCoord: BASELINE_TOP_Y,
      minCoord: BASELINE_MIN,
      maxCoord: BASELINE_MAX,
      aimDirX: 0,
      aimDirY: 1,
    };
  }

  // 4-player doubles: 1 Bottom, 2 Right, 3 Top, 4 Left
  if (slot === 1) {
    return {
      axis: 'x',
      fixedCoord: BASELINE_BOTTOM_Y,
      minCoord: BASELINE_MIN,
      maxCoord: BASELINE_MAX,
      aimDirX: 0,
      aimDirY: -1,
    };
  }
  if (slot === 2) {
    return {
      axis: 'y',
      fixedCoord: BASELINE_RIGHT_X,
      minCoord: BASELINE_MIN,
      maxCoord: BASELINE_MAX,
      aimDirX: -1,
      aimDirY: 0,
    };
  }
  if (slot === 3) {
    return {
      axis: 'x',
      fixedCoord: BASELINE_TOP_Y,
      minCoord: BASELINE_MIN,
      maxCoord: BASELINE_MAX,
      aimDirX: 0,
      aimDirY: 1,
    };
  }
  return {
    axis: 'y',
    fixedCoord: BASELINE_LEFT_X,
    minCoord: BASELINE_MIN,
    maxCoord: BASELINE_MAX,
    aimDirX: 1,
    aimDirY: 0,
  };
}

export function isStrikerInLegalZone(
  slot: number,
  playerCount: 2 | 4,
  x: number,
  y: number
): boolean {
  const zone = getBaselineForSlot(slot, playerCount);
  if (zone.axis === 'x') {
    return (
      Math.abs(y - zone.fixedCoord) <= 2 &&
      x >= zone.minCoord - 1 &&
      x <= zone.maxCoord + 1
    );
  }
  return (
    Math.abs(x - zone.fixedCoord) <= 2 &&
    y >= zone.minCoord - 1 &&
    y <= zone.maxCoord + 1
  );
}

function q(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function createInitialRack(): CarromPiece[] {
  const pieces: CarromPiece[] = [
    { id: 'queen', color: 'queen', x: BOARD_CENTER, y: BOARD_CENTER },
  ];

  const d1 = PIECE_RADIUS * 2 + 1.5; // ~33.5
  let wIdx = 1;
  let bIdx = 1;

  // Inner ring: 6 pieces alternating white & black
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 - Math.PI / 2;
    const color: CarromColor = i % 2 === 0 ? 'white' : 'black';
    const id = color === 'white' ? `w${wIdx++}` : `b${bIdx++}`;
    pieces.push({
      id,
      color,
      x: q(BOARD_CENTER + Math.cos(angle) * d1),
      y: q(BOARD_CENTER + Math.sin(angle) * d1),
    });
  }

  // Outer ring: 12 pieces (6 corners at 2*d1, 6 edges at sqrt(3)*d1)
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6 - Math.PI / 2;
    const radius = i % 2 === 0 ? d1 * 2 : d1 * Math.sqrt(3);
    const color: CarromColor = i % 2 === 0 ? 'white' : 'black';
    const id = color === 'white' ? `w${wIdx++}` : `b${bIdx++}`;
    pieces.push({
      id,
      color,
      x: q(BOARD_CENTER + Math.cos(angle) * radius),
      y: q(BOARD_CENTER + Math.sin(angle) * radius),
    });
  }

  return pieces;
}

export function placePieceNearCenter(
  existingPieces: CarromPiece[],
  pieceId: string,
  color: CarromColor
): CarromPiece[] {
  const filtered = existingPieces.filter((p) => p.id !== pieceId);
  const minGap = PIECE_RADIUS * 2 + 1.5;

  const isFree = (cx: number, cy: number): boolean => {
    if (
      cx < BOARD_MIN + PIECE_RADIUS + 4 ||
      cx > BOARD_MAX - PIECE_RADIUS - 4 ||
      cy < BOARD_MIN + PIECE_RADIUS + 4 ||
      cy > BOARD_MAX - PIECE_RADIUS - 4
    ) {
      return false;
    }
    return filtered.every((p) => Math.hypot(p.x - cx, p.y - cy) >= minGap);
  };

  if (isFree(BOARD_CENTER, BOARD_CENTER)) {
    return [...filtered, { id: pieceId, color, x: BOARD_CENTER, y: BOARD_CENTER }];
  }

  for (let r = 6; r <= 240; r += 6) {
    const steps = Math.max(12, Math.round((2 * Math.PI * r) / 10));
    for (let i = 0; i < steps; i++) {
      const a = (i * 2 * Math.PI) / steps;
      const cx = q(BOARD_CENTER + Math.cos(a) * r);
      const cy = q(BOARD_CENTER + Math.sin(a) * r);
      if (isFree(cx, cy)) {
        return [...filtered, { id: pieceId, color, x: cx, y: cy }];
      }
    }
  }

  return [...filtered, { id: pieceId, color, x: BOARD_CENTER, y: BOARD_CENTER }];
}

interface SimBody {
  id: string;
  color: CarromColor | 'striker';
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  mass: number;
  pocketed: boolean;
}

export function simulate(
  initialPieces: CarromPiece[],
  strikerStart: { x: number; y: number },
  velocity: { vx: number; vy: number }
): SimulateResult {
  const bodies: SimBody[] = initialPieces.map((p) => ({
    id: p.id,
    color: p.color,
    x: q(p.x),
    y: q(p.y),
    vx: 0,
    vy: 0,
    r: PIECE_RADIUS,
    mass: 1.0,
    pocketed: false,
  }));

  const initialCenterIds = new Set(
    initialPieces
      .filter((p) => Math.hypot(p.x - BOARD_CENTER, p.y - BOARD_CENTER) <= 105)
      .map((p) => p.id)
  );

  const clampedSpeed = Math.hypot(velocity.vx, velocity.vy);
  const scale = clampedSpeed > MAX_SHOT_SPEED ? MAX_SHOT_SPEED / clampedSpeed : 1;

  const striker: SimBody = {
    id: 'striker',
    color: 'striker',
    x: q(strikerStart.x),
    y: q(strikerStart.y),
    vx: q(velocity.vx * scale),
    vy: q(velocity.vy * scale),
    r: STRIKER_RADIUS,
    mass: 2.35,
    pocketed: false,
  };

  const allBodies = [striker, ...bodies];
  const pocketEvents: PocketEvent[] = [];
  let strikerTouchedPiece = false;
  let hitCenterPieces = false;
  let strikerPocketed = false;
  let strikerLeftBoard = clampedSpeed > JUMP_BOARD_SPEED;

  const frames: SimulateResult['frames'] = [];
  const DT = 1 / 60;
  const SUBSTEPS = 3;
  const SUB_DT = DT / SUBSTEPS;
  const FRICTION_PER_FRAME = 0.978;
  const RESTITUTION = 0.89;
  const WALL_RESTITUTION = 0.82;
  const MAX_FRAMES = 320;

  let step = 0;

  for (let frame = 0; frame < MAX_FRAMES; frame++) {
    for (let sub = 0; sub < SUBSTEPS; sub++) {
      step += 1;

      // Move active bodies
      for (const b of allBodies) {
        if (b.pocketed) continue;
        b.x = q(b.x + b.vx * SUB_DT);
        b.y = q(b.y + b.vy * SUB_DT);
      }

      // Check pockets
      for (const b of allBodies) {
        if (b.pocketed) continue;
        for (const pocket of POCKETS) {
          const dist = Math.hypot(b.x - pocket.x, b.y - pocket.y);
          if (dist <= POCKET_RADIUS) {
            b.pocketed = true;
            b.vx = 0;
            b.vy = 0;
            pocketEvents.push({
              pieceId: b.id,
              color: b.color,
              pocket: pocket.id,
              step,
            });
            if (b.id === 'striker') {
              strikerPocketed = true;
            }
            break;
          }
        }
      }

      // Wall collisions
      for (const b of allBodies) {
        if (b.pocketed) continue;
        if (b.x - b.r < BOARD_MIN) {
          if (b.id === 'striker' && Math.abs(b.vx) > JUMP_BOARD_SPEED) {
            strikerLeftBoard = true;
            b.pocketed = true;
          } else {
            b.x = BOARD_MIN + b.r;
            b.vx = q(Math.abs(b.vx) * WALL_RESTITUTION);
          }
        } else if (b.x + b.r > BOARD_MAX) {
          if (b.id === 'striker' && Math.abs(b.vx) > JUMP_BOARD_SPEED) {
            strikerLeftBoard = true;
            b.pocketed = true;
          } else {
            b.x = BOARD_MAX - b.r;
            b.vx = q(-Math.abs(b.vx) * WALL_RESTITUTION);
          }
        }

        if (b.y - b.r < BOARD_MIN) {
          if (b.id === 'striker' && Math.abs(b.vy) > JUMP_BOARD_SPEED) {
            strikerLeftBoard = true;
            b.pocketed = true;
          } else {
            b.y = BOARD_MIN + b.r;
            b.vy = q(Math.abs(b.vy) * WALL_RESTITUTION);
          }
        } else if (b.y + b.r > BOARD_MAX) {
          if (b.id === 'striker' && Math.abs(b.vy) > JUMP_BOARD_SPEED) {
            strikerLeftBoard = true;
            b.pocketed = true;
          } else {
            b.y = BOARD_MAX - b.r;
            b.vy = q(-Math.abs(b.vy) * WALL_RESTITUTION);
          }
        }
      }

      // Pairwise elastic circle collisions
      for (let i = 0; i < allBodies.length; i++) {
        const a = allBodies[i];
        if (a.pocketed) continue;
        for (let j = i + 1; j < allBodies.length; j++) {
          const b = allBodies[j];
          if (b.pocketed) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const minDist = a.r + b.r;

          if (dist < minDist && dist > 0.0001) {
            if (a.id === 'striker' || b.id === 'striker') {
              strikerTouchedPiece = true;
              const other = a.id === 'striker' ? b : a;
              if (initialCenterIds.has(other.id)) {
                hitCenterPieces = true;
              }
            }

            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minDist - dist;
            const totalMass = a.mass + b.mass;

            a.x = q(a.x - nx * overlap * (b.mass / totalMass));
            a.y = q(a.y - ny * overlap * (b.mass / totalMass));
            b.x = q(b.x + nx * overlap * (a.mass / totalMass));
            b.y = q(b.y + ny * overlap * (a.mass / totalMass));

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;

            if (velAlongNormal < 0) {
              const jImpulse = (-(1 + RESTITUTION) * velAlongNormal) / (1 / a.mass + 1 / b.mass);
              const ix = jImpulse * nx;
              const iy = jImpulse * ny;
              a.vx = q(a.vx - ix / a.mass);
              a.vy = q(a.vy - iy / a.mass);
              b.vx = q(b.vx + ix / b.mass);
              b.vy = q(b.vy + iy / b.mass);
            }
          }
        }
      }
    }

    // Apply frame friction and stop threshold
    let anyMoving = false;
    for (const b of allBodies) {
      if (b.pocketed) continue;
      b.vx = q(b.vx * FRICTION_PER_FRAME);
      b.vy = q(b.vy * FRICTION_PER_FRAME);
      const speed = Math.hypot(b.vx, b.vy);
      if (speed < 4.5) {
        b.vx = 0;
        b.vy = 0;
      } else {
        anyMoving = true;
      }
    }

    if (frame % 2 === 0 || !anyMoving) {
      frames.push({
        striker: { x: striker.x, y: striker.y, active: !striker.pocketed },
        pieces: bodies
          .filter((b) => !b.pocketed)
          .map((b) => ({ id: b.id, color: b.color as CarromColor, x: b.x, y: b.y })),
      });
    }

    if (!anyMoving) break;
  }

  return {
    pieces: bodies
      .filter((b) => !b.pocketed)
      .map((b) => ({ id: b.id, color: b.color as CarromColor, x: b.x, y: b.y })),
    pocketEvents,
    strikerTouchedPiece,
    strikerPocketed,
    strikerLeftBoard,
    hitCenterPieces,
    steps: step,
    frames,
  };
}

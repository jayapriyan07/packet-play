import { ChevronDown, ChevronUp, Info, Play, ShieldCheck, Trophy } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CarromHouseRulesPanel } from './CarromHouseRules';
import {
  BASELINE_MAX,
  BASELINE_MIN,
  BOARD_CENTER,
  BOARD_MAX,
  BOARD_MIN,
  BOARD_SIZE,
  getBaselineForSlot,
  MAX_SHOT_SPEED,
  PIECE_RADIUS,
  POCKET_RADIUS,
  POCKETS,
  simulate,
  STRIKER_RADIUS,
} from './physics';
import { getSlotColor, getTeamColor } from './rules';
import type { CarromPiece, CarromState, SimulateResult } from './types';
import type { GameBoardProps } from '../types';

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vr: number;
}

const CONFETTI_COLORS = ['#fbbf24', '#2dd4bf', '#f43f5e', '#38bdf8', '#a78bfa'];

const MatchConfettiOverlay: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 600;
    const height = 420;
    canvas.width = width;
    canvas.height = height;

    const particles: ConfettiParticle[] = Array.from({ length: 68 }, (_, i) => ({
      x: (i / 68) * width + Math.random() * 12,
      y: -20 - Math.random() * 180,
      vx: (Math.random() - 0.5) * 2.4,
      vy: 2.2 + Math.random() * 2.8,
      size: 5 + Math.random() * 6,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      rotation: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.16,
    }));

    let rafId = 0;
    let frames = 0;

    const tick = () => {
      frames += 1;
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.03;
        p.rotation += p.vr;
        if (p.y > height + 20 && frames < 160) {
          p.y = -15;
          p.vy = 2.2 + Math.random() * 2.2;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      }
      if (frames < 260) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full object-cover rounded-2xl"
    />
  );
};

export const CarromBoard: React.FC<GameBoardProps<CarromState>> = ({
  state,
  isMyTurn,
  onMakeMove,
  disabled,
  theme,
}) => {
  const isWoodTheme = theme?.boardDecoration === 'wood';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const zone = useMemo(
    () => getBaselineForSlot(state.currentSlot, state.playerCount),
    [state.currentSlot, state.playerCount]
  );

  // Striker coordinate along current player's baseline [BASELINE_MIN..BASELINE_MAX]
  const [strikerSlide, setStrikerSlide] = useState<number>(BOARD_CENTER);
  const [dragAim, setDragAim] = useState<{ x: number; y: number } | null>(null);
  const [showInfo, setShowInfo] = useState(false);

  // Animation frames from local shot simulation
  const [animFrame, setAnimFrame] = useState<{
    striker: { x: number; y: number; active: boolean };
    pieces: CarromPiece[];
  } | null>(null);
  const animRafRef = useRef<number | null>(null);

  // Reset striker position cleanly when turn/board changes
  useEffect(() => {
    setStrikerSlide(BOARD_CENTER);
    setDragAim(null);
  }, [state.currentSlot, state.boardNumber, state.shotCount]);

  useEffect(() => {
    return () => {
      if (animRafRef.current !== null) {
        cancelAnimationFrame(animRafRef.current);
      }
    };
  }, []);

  const strikerPos = useMemo(() => {
    const clamped = Math.max(BASELINE_MIN, Math.min(BASELINE_MAX, strikerSlide));
    if (zone.axis === 'x') {
      return { x: clamped, y: zone.fixedCoord };
    }
    return { x: zone.fixedCoord, y: clamped };
  }, [strikerSlide, zone]);

  const activeColor = getSlotColor(state.currentSlot, state.whiteTeam);
  const teamAColor = getTeamColor('A', state.whiteTeam);
  const teamBColor = getTeamColor('B', state.whiteTeam);

  const whiteRemaining = useMemo(
    () => state.pieces.filter((p) => p.color === 'white').length,
    [state.pieces]
  );
  const blackRemaining = useMemo(
    () => state.pieces.filter((p) => p.color === 'black').length,
    [state.pieces]
  );

  const canShoot = !disabled && !state.boardOver && !state.matchOver && isMyTurn && !animFrame;

  const computeVelocityFromAim = useCallback(
    (aimPoint: { x: number; y: number }) => {
      const dx = strikerPos.x - aimPoint.x;
      const dy = strikerPos.y - aimPoint.y;
      const pullDist = Math.hypot(dx, dy);
      if (pullDist < 14) return null;
      const maxPull = 175;
      const powerRatio = Math.min(1, pullDist / maxPull);
      const speed = Math.max(120, powerRatio * (MAX_SHOT_SPEED - 40));
      return {
        vx: Math.round((dx / pullDist) * speed),
        vy: Math.round((dy / pullDist) * speed),
        powerPct: Math.round(powerRatio * 100),
        nx: dx / pullDist,
        ny: dy / pullDist,
      };
    },
    [strikerPos]
  );

  const playSimulatedFrames = useCallback((sim: SimulateResult) => {
    if (animRafRef.current !== null) {
      cancelAnimationFrame(animRafRef.current);
    }
    if (sim.frames.length === 0) {
      setAnimFrame(null);
      return;
    }

    let idx = 0;
    const step = () => {
      if (idx >= sim.frames.length) {
        setAnimFrame(null);
        animRafRef.current = null;
        return;
      }
      setAnimFrame(sim.frames[idx]);
      idx += 1;
      animRafRef.current = requestAnimationFrame(step);
    };
    animRafRef.current = requestAnimationFrame(step);
  }, []);

  const fireShot = useCallback(
    (vx: number, vy: number) => {
      const sx = Math.round(strikerPos.x);
      const sy = Math.round(strikerPos.y);
      const rvx = Math.round(vx);
      const rvy = Math.round(vy);
      const sim = simulate(state.pieces, { x: sx, y: sy }, { vx: rvx, vy: rvy });
      playSimulatedFrames(sim);
      onMakeMove(`${sx}:${sy}:${rvx}:${rvy}`);
    },
    [onMakeMove, playSimulatedFrames, state.pieces, strikerPos.x, strikerPos.y]
  );

  // Canvas pointer handling
  const toBoardCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: BOARD_CENTER, y: BOARD_CENTER };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * BOARD_SIZE,
      y: ((clientY - rect.top) / rect.height) * BOARD_SIZE,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canShoot) return;
    const pt = toBoardCoords(e.clientX, e.clientY);
    const distToStriker = Math.hypot(pt.x - strikerPos.x, pt.y - strikerPos.y);

    if (distToStriker <= STRIKER_RADIUS * 2.7) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragAim(pt);
      return;
    }

    // Tapping along the legal baseline moves the striker there immediately
    if (zone.axis === 'x' && Math.abs(pt.y - zone.fixedCoord) <= 44) {
      setStrikerSlide(Math.max(BASELINE_MIN, Math.min(BASELINE_MAX, pt.x)));
    } else if (zone.axis === 'y' && Math.abs(pt.x - zone.fixedCoord) <= 44) {
      setStrikerSlide(Math.max(BASELINE_MIN, Math.min(BASELINE_MAX, pt.y)));
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragAim || !canShoot) return;
    setDragAim(toBoardCoords(e.clientX, e.clientY));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragAim) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const endPt = toBoardCoords(e.clientX, e.clientY);
    setDragAim(null);
    const aim = computeVelocityFromAim(endPt);
    if (aim && canShoot) {
      fireShot(aim.vx, aim.vy);
    }
  };

  // Draw the board on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const piecesToDraw = animFrame ? animFrame.pieces : state.pieces;
    const strikerToDraw = animFrame
      ? animFrame.striker
      : { x: strikerPos.x, y: strikerPos.y, active: !state.boardOver && !state.matchOver };

    ctx.clearRect(0, 0, BOARD_SIZE, BOARD_SIZE);

    // Outer wooden frame
    ctx.fillStyle = '#2d1c12';
    ctx.fillRect(0, 0, BOARD_SIZE, BOARD_SIZE);
    ctx.strokeStyle = '#533522';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, BOARD_SIZE - 6, BOARD_SIZE - 6);

    // Inner birch playing surface
    const grad = ctx.createRadialGradient(
      BOARD_CENTER,
      BOARD_CENTER,
      60,
      BOARD_CENTER,
      BOARD_CENTER,
      500
    );
    grad.addColorStop(0, '#edd3a7');
    grad.addColorStop(1, '#d7b47c');
    ctx.fillStyle = grad;
    ctx.fillRect(BOARD_MIN, BOARD_MIN, BOARD_MAX - BOARD_MIN, BOARD_MAX - BOARD_MIN);

    // Inner rail border
    ctx.strokeStyle = '#4a2e1b';
    ctx.lineWidth = 4;
    ctx.strokeRect(BOARD_MIN, BOARD_MIN, BOARD_MAX - BOARD_MIN, BOARD_MAX - BOARD_MIN);

    // Center decorative circle + queen spot
    ctx.save();
    ctx.strokeStyle = 'rgba(136, 39, 32, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(BOARD_CENTER, BOARD_CENTER, 76, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(BOARD_CENTER, BOARD_CENTER, 19, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(190, 18, 60, 0.16)';
    ctx.fill();
    ctx.strokeStyle = '#9f1239';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Draw all baselines (4 in doubles, 2 in singles)
    const drawBaseline = (
      axis: 'x' | 'y',
      fixed: number,
      isActiveZone: boolean
    ) => {
      ctx.save();
      const lineAlpha = isActiveZone ? 0.9 : 0.35;
      const offset = 15;

      if (axis === 'x') {
        if (isActiveZone) {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
          ctx.fillRect(
            BASELINE_MIN - 14,
            fixed - 18,
            BASELINE_MAX - BASELINE_MIN + 28,
            36
          );
        }
        ctx.strokeStyle = isActiveZone
          ? 'rgba(180, 83, 9, 0.9)'
          : `rgba(74, 46, 27, ${lineAlpha})`;
        ctx.lineWidth = isActiveZone ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.moveTo(BASELINE_MIN, fixed - offset);
        ctx.lineTo(BASELINE_MAX, fixed - offset);
        ctx.moveTo(BASELINE_MIN, fixed + offset);
        ctx.lineTo(BASELINE_MAX, fixed + offset);
        ctx.stroke();

        for (const endX of [BASELINE_MIN, BASELINE_MAX]) {
          ctx.beginPath();
          ctx.arc(endX, fixed, 16, 0, Math.PI * 2);
          ctx.fillStyle = isActiveZone ? '#b91c1c' : 'rgba(153, 27, 27, 0.5)';
          ctx.fill();
          ctx.strokeStyle = '#29170b';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      } else {
        if (isActiveZone) {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
          ctx.fillRect(
            fixed - 18,
            BASELINE_MIN - 14,
            36,
            BASELINE_MAX - BASELINE_MIN + 28
          );
        }
        ctx.strokeStyle = isActiveZone
          ? 'rgba(180, 83, 9, 0.9)'
          : `rgba(74, 46, 27, ${lineAlpha})`;
        ctx.lineWidth = isActiveZone ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.moveTo(fixed - offset, BASELINE_MIN);
        ctx.lineTo(fixed - offset, BASELINE_MAX);
        ctx.moveTo(fixed + offset, BASELINE_MIN);
        ctx.lineTo(fixed + offset, BASELINE_MAX);
        ctx.stroke();

        for (const endY of [BASELINE_MIN, BASELINE_MAX]) {
          ctx.beginPath();
          ctx.arc(fixed, endY, 16, 0, Math.PI * 2);
          ctx.fillStyle = isActiveZone ? '#b91c1c' : 'rgba(153, 27, 27, 0.5)';
          ctx.fill();
          ctx.strokeStyle = '#29170b';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    const activeSlot = state.currentSlot;
    drawBaseline('x', 640, activeSlot === 1);
    drawBaseline('x', 160, state.playerCount === 2 ? activeSlot === 2 : activeSlot === 3);
    if (state.playerCount === 4) {
      drawBaseline('y', 640, activeSlot === 2);
      drawBaseline('y', 160, activeSlot === 4);
    }

    // 4 Corner Pockets
    for (const p of POCKETS) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, POCKET_RADIUS + 4, 0, Math.PI * 2);
      ctx.fillStyle = '#3b2416';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(p.x, p.y, POCKET_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = '#090b10';
      ctx.fill();
      ctx.restore();
    }

    // Diagonal foul/corner arrow lines
    ctx.save();
    ctx.strokeStyle = 'rgba(74, 46, 27, 0.4)';
    ctx.lineWidth = 1.6;
    const arrows: Array<[number, number, number, number]> = [
      [140, 140, 232, 232],
      [660, 140, 568, 232],
      [140, 660, 232, 568],
      [660, 660, 568, 568],
    ];
    for (const [x1, y1, x2, y2] of arrows) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.restore();

    // Draw Carrom pieces
    for (const piece of piecesToDraw) {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 2;

      ctx.beginPath();
      ctx.arc(piece.x, piece.y, PIECE_RADIUS, 0, Math.PI * 2);
      if (piece.color === 'white') {
        ctx.fillStyle = '#f8f2e4';
        ctx.fill();
        ctx.strokeStyle = '#b49b76';
      } else if (piece.color === 'black') {
        ctx.fillStyle = '#1f2633';
        ctx.fill();
        ctx.strokeStyle = '#0f131b';
      } else {
        ctx.fillStyle = '#e11d48';
        ctx.fill();
        ctx.strokeStyle = '#881337';
      }
      ctx.lineWidth = 2;
      ctx.stroke();

      // Inner turned ring
      ctx.shadowColor = 'transparent';
      ctx.beginPath();
      ctx.arc(piece.x, piece.y, PIECE_RADIUS * 0.58, 0, Math.PI * 2);
      ctx.strokeStyle =
        piece.color === 'white'
          ? 'rgba(180, 155, 118, 0.5)'
          : piece.color === 'black'
            ? 'rgba(148, 163, 184, 0.25)'
            : 'rgba(255, 228, 230, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // Aim guide when dragging
    if (dragAim && canShoot) {
      const aim = computeVelocityFromAim(dragAim);
      if (aim) {
        ctx.save();
        // Slingshot pullback line
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(strikerPos.x, strikerPos.y);
        ctx.lineTo(dragAim.x, dragAim.y);
        ctx.stroke();

        // Pullback handle knob
        ctx.beginPath();
        ctx.arc(dragAim.x, dragAim.y, 10, 0, Math.PI * 2);
        ctx.fillStyle = '#fbbf24';
        ctx.fill();

        // Forward aim line
        ctx.setLineDash([8, 8]);
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(strikerPos.x, strikerPos.y);
        ctx.lineTo(
          strikerPos.x + aim.nx * (110 + aim.powerPct * 2.2),
          strikerPos.y + aim.ny * (110 + aim.powerPct * 2.2)
        );
        ctx.stroke();
        ctx.restore();
      }
    }

    // Draw Striker
    if (strikerToDraw.active) {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;

      ctx.beginPath();
      ctx.arc(strikerToDraw.x, strikerToDraw.y, STRIKER_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.shadowColor = 'transparent';
      ctx.beginPath();
      ctx.arc(strikerToDraw.x, strikerToDraw.y, STRIKER_RADIUS * 0.56, 0, Math.PI * 2);
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }, [
    animFrame,
    canShoot,
    computeVelocityFromAim,
    dragAim,
    state.boardOver,
    state.currentSlot,
    state.matchOver,
    state.pieces,
    state.playerCount,
    strikerPos.x,
    strikerPos.y,
  ]);

  const aimPreview = dragAim ? computeVelocityFromAim(dragAim) : null;

  return (
    <div className="space-y-3.5">
      {/* Match Scoreboard Bar */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl fog-subcard px-2.5 py-2">
          <div className="text-[11px] fog-text-muted">
            {state.playerCount === 4 ? 'Team A (P1 & P3)' : 'Player 1'}
          </div>
          <div className="text-sm font-bold fog-text tabular-nums mt-0.5">
            {state.matchScores.A} pts
          </div>
          <div className="text-[11px] fog-text-muted capitalize">
            {teamAColor} ({teamAColor === 'white' ? whiteRemaining : blackRemaining} left)
          </div>
        </div>

        <div className="rounded-xl fog-subcard px-2.5 py-2 flex flex-col justify-center">
          <div className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold tabular-nums">
            Board {state.boardNumber}
          </div>
          <div className="text-xs fog-text font-semibold mt-0.5 tabular-nums">
            {state.rules.winningPoints === 1
              ? 'Single board'
              : `To ${state.rules.winningPoints} pts`}
          </div>
          <div className="text-[11px] fog-text-muted mt-0.5 capitalize">
            Queen: {state.queenState === 'on_board' ? 'On board' : state.queenState === 'pending_cover' ? 'Pending' : 'Covered'}
          </div>
        </div>

        <div className="rounded-xl fog-subcard px-2.5 py-2">
          <div className="text-[11px] fog-text-muted">
            {state.playerCount === 4 ? 'Team B (P2 & P4)' : 'Player 2'}
          </div>
          <div className="text-sm font-bold fog-text tabular-nums mt-0.5">
            {state.matchScores.B} pts
          </div>
          <div className="text-[11px] fog-text-muted capitalize">
            {teamBColor} ({teamBColor === 'white' ? whiteRemaining : blackRemaining} left)
          </div>
        </div>
      </div>

      {/* Prominent Queen Cover Pending Banner */}
      {state.queenState === 'pending_cover' && !state.boardOver && (
        <div
          role="status"
          className="rounded-xl bg-rose-500/15 border border-rose-500/50 dark:border-rose-400/50 px-4 py-2.5 text-center text-sm font-bold text-rose-800 dark:text-rose-200"
        >
          Cover the queen! Pocket one of your {activeColor} pieces on this shot.
        </div>
      )}

      {/* Owed Pieces Banner */}
      {(state.owedPieces.A > 0 || state.owedPieces.B > 0) && (
        <div className="rounded-xl bg-amber-500/12 border border-amber-500/40 dark:border-amber-400/35 px-3.5 py-2 flex flex-wrap items-center justify-center gap-4 text-xs font-semibold text-amber-900 dark:text-amber-200 tabular-nums">
          {state.owedPieces.A > 0 && (
            <span>
              {state.playerCount === 4 ? 'Team A' : 'Player 1'} — Owed pieces:{' '}
              {state.owedPieces.A}
            </span>
          )}
          {state.owedPieces.B > 0 && (
            <span>
              {state.playerCount === 4 ? 'Team B' : 'Player 2'} — Owed pieces:{' '}
              {state.owedPieces.B}
            </span>
          )}
        </div>
      )}

      {/* Last Event Message */}
      <div className="rounded-xl fog-subcard px-3.5 py-2 text-xs fog-text-secondary text-center">
        {state.lastEventMessage}
      </div>

      {/* Board Area / Board Over / Match Over */}
      <div className="relative w-full max-w-[520px] mx-auto">
        <div
          className={
            isWoodTheme
              ? 'relative rounded-[22px] p-2 sm:p-2.5 border-[3px] shadow-2xl'
              : 'relative'
          }
          style={
            isWoodTheme
              ? {
                  background:
                    'linear-gradient(145deg, #5A3118 0%, #3E200F 48%, #2B1509 100%)',
                  borderColor: '#7A4726',
                }
              : undefined
          }
        >
          {isWoodTheme && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[20px] z-10"
              style={{
                background:
                  'radial-gradient(circle at 50% 25%, rgba(254, 243, 199, 0.14), transparent 62%)',
              }}
            />
          )}
          <canvas
            ref={canvasRef}
            width={BOARD_SIZE}
            height={BOARD_SIZE}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`relative z-0 w-full aspect-square rounded-2xl border border-black/20 dark:border-white/15 touch-none select-none ${
              canShoot ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
            }`}
          />
        </div>

        {aimPreview && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 rounded-lg bg-[#0B0E14]/90 border border-amber-400/40 px-3 py-1 text-xs font-mono font-bold text-amber-300 tabular-nums pointer-events-none">
            Power {aimPreview.powerPct}%
          </div>
        )}

        {/* Board Summary Screen (between boards) */}
        {state.boardOver && !state.matchOver && state.lastBoardSummary && (
          <div className="mt-4 rounded-2xl fog-subcard border-amber-500/45 dark:border-amber-400/40 p-5 text-center space-y-3">
            <div className="text-xs font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
              Board {state.lastBoardSummary.boardNumber} Complete
            </div>
            <h3 className="text-lg font-bold fog-text capitalize">
              {state.playerCount === 4
                ? `Team ${state.lastBoardSummary.winnerTeam}`
                : state.lastBoardSummary.winnerTeam === 'A'
                  ? 'Player 1'
                  : 'Player 2'}{' '}
              ({state.lastBoardSummary.winnerColor}) wins +{state.lastBoardSummary.boardPoints}{' '}
              pts
            </h3>
            <div className="text-xs fog-text-secondary space-y-1 tabular-nums">
              <p>Opponent pieces left on board: {state.lastBoardSummary.opponentPiecesLeft} pts</p>
              <p>
                Queen bonus:{' '}
                {state.lastBoardSummary.queenPoints > 0
                  ? '+3 pts'
                  : '0 pts (not covered or score ≥ 22)'}
              </p>
              <p className="fog-text font-semibold pt-1">
                Match score: {state.lastBoardSummary.totalMatchScores.A} –{' '}
                {state.lastBoardSummary.totalMatchScores.B}
              </p>
              <p className="fog-text-muted">
                Next board: Player {state.lastBoardSummary.nextBreakingSlot} breaks with White
              </p>
            </div>

            <button
              type="button"
              onClick={() => onMakeMove('NB')}
              className="w-full min-h-[48px] px-5 rounded-xl bg-amber-400 text-[#0B0E14] font-bold text-sm flex items-center justify-center gap-2 hover:bg-amber-300 active:scale-[0.98] transition-all"
            >
              <Play className="w-4 h-4 fill-current" />
              Next board
            </button>
          </div>
        )}

        {/* Match Win Screen with Confetti */}
        {state.matchOver && (
          <div className="relative overflow-hidden mt-4 rounded-2xl fog-subcard border-emerald-500/50 dark:border-emerald-400/50 p-6 text-center space-y-2.5">
            <MatchConfettiOverlay />
            <div className="relative z-10 flex justify-center">
              <div className="w-12 h-12 rounded-2xl bg-emerald-400/15 border border-emerald-500/40 dark:border-emerald-400/40 flex items-center justify-center">
                <Trophy className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
              </div>
            </div>
            <h3 className="relative z-10 text-xl font-bold text-emerald-700 dark:text-emerald-300">
              {state.playerCount === 4
                ? `Team ${state.winnerTeam}`
                : state.winnerTeam === 'A'
                  ? 'Player 1'
                  : 'Player 2'}{' '}
              wins the match!
            </h3>
            <p className="relative z-10 text-sm fog-text font-semibold tabular-nums">
              Final score: {state.matchScores.A} – {state.matchScores.B}
            </p>
            {state.lastBoardSummary && (
              <p className="relative z-10 text-xs fog-text-muted tabular-nums">
                Board {state.lastBoardSummary.boardNumber} sealed +{state.lastBoardSummary.boardPoints} pts
              </p>
            )}
          </div>
        )}
      </div>

      {/* Striker Baseline Slider & Quick Aim Helper */}
      {!state.boardOver && !state.matchOver && (
        <div className="rounded-xl fog-subcard p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium fog-text">
              {canShoot
                ? `Position Striker (${activeColor.toUpperCase()}) & drag back on striker to shoot`
                : `Waiting for Player ${state.currentSlot} (${activeColor})`}
            </span>
            <span className="font-mono fog-text-muted tabular-nums">
              {zone.axis === 'x' ? `x=${Math.round(strikerPos.x)}` : `y=${Math.round(strikerPos.y)}`}
            </span>
          </div>

          <input
            type="range"
            min={BASELINE_MIN}
            max={BASELINE_MAX}
            step={1}
            disabled={!canShoot}
            value={strikerSlide}
            onChange={(e) => setStrikerSlide(Number(e.target.value))}
            aria-label="Position striker along legal baseline"
            className="w-full accent-amber-500 dark:accent-amber-400 h-8 cursor-pointer disabled:opacity-40"
          />
        </div>
      )}

      {/* Collapsible Rules & Deterministic Sync Info Panel */}
      <div className="rounded-xl fog-subcard px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => setShowInfo((v) => !v)}
          className="w-full min-h-[40px] flex items-center justify-between gap-2 text-xs font-semibold fog-text-secondary hover:opacity-80"
        >
          <span className="flex items-center gap-2">
            <Info className="w-4 h-4 text-amber-500 dark:text-amber-400" />
            House Rules &amp; Sync Checksum
          </span>
          <span className="flex items-center gap-2 font-mono fog-text-muted">
            <span>{state.checksum}</span>
            {showInfo ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {showInfo && (
          <div className="mt-3 pt-3 border-t border-[var(--fog-border)] space-y-3">
            <div className="rounded-xl fog-card px-3 py-2 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 fog-text-secondary">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Deterministic Board Checksum
              </span>
              <span className="font-mono font-bold text-amber-600 dark:text-amber-300 select-all">
                {state.checksum}
              </span>
            </div>
            <CarromHouseRulesPanel rules={state.rules} editable={false} />
          </div>
        )}
      </div>
    </div>
  );
};

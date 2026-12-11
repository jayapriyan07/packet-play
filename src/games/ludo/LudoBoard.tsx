import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Dices,
  RefreshCw,
  ShieldCheck,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  playCapturePopSound,
  playDiceRattleSound,
  playFanfareSound,
  playHomeSafeChimeSound,
  playPawnStepSound,
  triggerVibration,
} from '../../sound';
import type { GameBoardProps } from '../types';
import {
  getColorForSlot,
  getTrackIndex,
  LUDO_SAFE_TRACK_INDICES,
  LUDO_STAR_TRACK_INDICES,
  LUDO_SYMBOLS,
} from './engine';
import { LudoHouseRulesPanel } from './LudoHouseRules';
import type { LudoState } from './types';

const VIEW_SIZE = 600;
const CELL = 40; // 15 * 40 = 600

interface Pt {
  x: number;
  y: number;
}

const cellCenter = (col: number, row: number): Pt => ({
  x: col * CELL + CELL / 2,
  y: row * CELL + CELL / 2,
});

// 52 outer track squares ordered clockwise starting from Red's start (col 1, row 6)
const OUTER_TRACK_CELLS: Array<[number, number]> = [
  [1, 6], [2, 6], [3, 6], [4, 6], [5, 6],          // 0..4   (0 = Red Start)
  [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0],  // 5..10  (8 = Star)
  [7, 0], [8, 0],                                  // 11..12
  [8, 1], [8, 2], [8, 3], [8, 4], [8, 5],          // 13..17 (13 = Green Start)
  [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6], // 18..23 (21 = Star)
  [14, 7], [14, 8],                                // 24..25
  [13, 8], [12, 8], [11, 8], [10, 8], [9, 8],      // 26..30 (26 = Yellow Start)
  [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14], // 31..36 (34 = Star)
  [7, 14], [6, 14],                                // 37..38
  [6, 13], [6, 12], [6, 11], [6, 10], [6, 9],      // 39..43 (39 = Blue Start)
  [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],  // 44..49 (47 = Star)
  [0, 7], [0, 6],                                  // 50..51
];

const HOME_COLUMN_CELLS: Record<number, Array<[number, number]>> = {
  1: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  2: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  3: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
  4: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
};

const HOME_YARD_SPOTS: Record<number, [Pt, Pt, Pt, Pt]> = {
  1: [{ x: 78, y: 78 }, { x: 162, y: 78 }, { x: 78, y: 162 }, { x: 162, y: 162 }],
  2: [{ x: 438, y: 78 }, { x: 522, y: 78 }, { x: 438, y: 162 }, { x: 522, y: 162 }],
  3: [{ x: 438, y: 438 }, { x: 522, y: 438 }, { x: 438, y: 522 }, { x: 522, y: 522 }],
  4: [{ x: 78, y: 438 }, { x: 162, y: 438 }, { x: 78, y: 522 }, { x: 162, y: 522 }],
};

const FINISH_ZONE_ANCHORS: Record<number, Pt> = {
  1: { x: 264, y: 300 },
  2: { x: 300, y: 264 },
  3: { x: 336, y: 300 },
  4: { x: 300, y: 336 },
};

const SLOT_THEME: Record<
  number,
  {
    name: string;
    fill: string;
    light: string;
    dark: string;
    stroke: string;
    ring: string;
    badgeBg: string;
    badgeText: string;
    borderClass: string;
  }
> = {
  1: {
    name: 'Red',
    fill: '#EF4444',
    light: '#FCA5A5',
    dark: '#B91C1C',
    stroke: '#FEE2E2',
    ring: '#F87171',
    badgeBg: 'bg-rose-500/15',
    badgeText: 'text-rose-700 dark:text-rose-300',
    borderClass: 'border-rose-500 dark:border-rose-400',
  },
  2: {
    name: 'Green',
    fill: '#22C55E',
    light: '#86EFAC',
    dark: '#15803D',
    stroke: '#DCFCE7',
    ring: '#4ADE80',
    badgeBg: 'bg-emerald-500/15',
    badgeText: 'text-emerald-700 dark:text-emerald-300',
    borderClass: 'border-emerald-500 dark:border-emerald-400',
  },
  3: {
    name: 'Yellow',
    fill: '#EAB308',
    light: '#FDE047',
    dark: '#A16207',
    stroke: '#FEF9C3',
    ring: '#FACC15',
    badgeBg: 'bg-amber-400/15',
    badgeText: 'text-amber-700 dark:text-amber-300',
    borderClass: 'border-amber-500 dark:border-amber-400',
  },
  4: {
    name: 'Blue',
    fill: '#3B82F6',
    light: '#93C5FD',
    dark: '#1D4ED8',
    stroke: '#DBEAFE',
    ring: '#60A5FA',
    badgeBg: 'bg-sky-500/15',
    badgeText: 'text-sky-700 dark:text-sky-300',
    borderClass: 'border-sky-500 dark:border-sky-400',
  },
};

function getPawnLogicalPosition(slot: number, pawnIdx: number, progress: number): Pt {
  if (progress < 0) {
    return HOME_YARD_SPOTS[slot]?.[pawnIdx] ?? { x: 80, y: 80 };
  }
  if (progress >= 56) {
    return FINISH_ZONE_ANCHORS[slot] ?? { x: 300, y: 300 };
  }
  if (progress >= 51) {
    const colIdx = progress - 51;
    const cell = HOME_COLUMN_CELLS[slot]?.[colIdx];
    return cell ? cellCenter(cell[0], cell[1]) : { x: 300, y: 300 };
  }
  const trackIdx = getTrackIndex(slot, progress);
  const cell = OUTER_TRACK_CELLS[trackIdx];
  return cell ? cellCenter(cell[0], cell[1]) : { x: 300, y: 300 };
}

function getLocationKey(slot: number, progress: number): string {
  if (progress < 0) return `yard:${slot}`;
  if (progress >= 56) return `finish:${slot}`;
  if (progress >= 51) return `home:${slot}:${progress}`;
  return `track:${getTrackIndex(slot, progress)}`;
}

// Pip positions on a 3x3 grid for dice faces 1..6
const DICE_PIPS: Record<number, number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const DiceFacePips: React.FC<{ value: number }> = ({ value }) => {
  const active = DICE_PIPS[value] ?? [4];
  return (
    <div className="grid grid-cols-3 grid-rows-3 w-full h-full p-2 gap-0.5">
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} className="flex items-center justify-center">
          {active.includes(i) && (
            <span className="w-2.5 h-2.5 rounded-full bg-slate-900 shadow-inner" />
          )}
        </div>
      ))}
    </div>
  );
};

const DiceCube3D: React.FC<{
  value: number;
  rolling: boolean;
  revealed: boolean;
  accentColor: string;
}> = ({ value, rolling, revealed, accentColor }) => {
  const faceTransform = useMemo(() => {
    if (rolling) return 'rotateX(360deg) rotateY(540deg) rotateZ(90deg)';
    if (!revealed) return 'rotateX(-22deg) rotateY(32deg)';
    switch (value) {
      case 1:
        return 'rotateX(0deg) rotateY(0deg)';
      case 2:
        return 'rotateX(-90deg) rotateY(0deg)';
      case 3:
        return 'rotateX(0deg) rotateY(-90deg)';
      case 4:
        return 'rotateX(0deg) rotateY(90deg)';
      case 5:
        return 'rotateX(90deg) rotateY(0deg)';
      case 6:
        return 'rotateX(180deg) rotateY(0deg)';
      default:
        return 'rotateX(0deg) rotateY(0deg)';
    }
  }, [value, rolling, revealed]);

  const faces: Array<{ num: number; tx: string }> = [
    { num: 1, tx: 'translateZ(28px)' },
    { num: 6, tx: 'rotateX(180deg) translateZ(28px)' },
    { num: 2, tx: 'rotateX(90deg) translateZ(28px)' },
    { num: 5, tx: 'rotateX(-90deg) translateZ(28px)' },
    { num: 3, tx: 'rotateY(90deg) translateZ(28px)' },
    { num: 4, tx: 'rotateY(-90deg) translateZ(28px)' },
  ];

  return (
    <div
      className="w-14 h-14 flex items-center justify-center shrink-0"
      style={{ perspective: '260px' }}
    >
      <div
        className="relative w-14 h-14 transition-transform duration-500 ease-out"
        style={{
          transformStyle: 'preserve-3d',
          transform: faceTransform,
        }}
      >
        {faces.map((f) => (
          <div
            key={f.num}
            className="absolute inset-0 rounded-xl bg-gradient-to-br from-white via-slate-100 to-slate-300 border-2 shadow-inner"
            style={{
              transform: f.tx,
              borderColor: revealed ? accentColor : 'rgba(148,163,184,0.6)',
              backfaceVisibility: 'hidden',
            }}
          >
            <DiceFacePips value={f.num} />
          </div>
        ))}
      </div>
    </div>
  );
};

const CONFETTI_PIECES = Array.from({ length: 28 }, (_, i) => ({
  id: i,
  left: ((i * 37) % 94) + 3,
  delay: (i % 7) * 90,
  color: ['#EF4444', '#22C55E', '#EAB308', '#3B82F6', '#F59E0B'][i % 5],
  rotate: (i * 45) % 360,
}));

export const LudoBoard: React.FC<GameBoardProps<LudoState>> = ({
  state,
  isMyTurn,
  gameOver,
  onMakeMove,
  soundEnabled = true,
  reduceEffects = false,
  autoMoveSinglePawn = false,
  playAllSides = false,
  onTogglePlayAllSides,
  lastMovePacket = null,
  boardOutOfSync = false,
  onRequestBoard,
  onSendBoardSync,
  rosterNames = {},
  localSlot = 1,
  theme,
}) => {
  const isFeltTheme = theme?.boardDecoration === 'felt';
  const [displayPawns, setDisplayPawns] = useState<Record<number, [number, number, number, number]>>(
    () => state.pawns
  );
  const [revealedRollNumber, setRevealedRollNumber] = useState<number>(0);
  const [isRolling, setIsRolling] = useState<boolean>(false);
  const [isHopping, setIsHopping] = useState<boolean>(false);
  const [popupText, setPopupText] = useState<string | null>(null);
  const [captureFlashTrackIdx, setCaptureFlashTrackIdx] = useState<number | null>(null);
  const [showRulesDrawer, setShowRulesDrawer] = useState<boolean>(false);
  const [showDebugDrawer, setShowDebugDrawer] = useState<boolean>(false);
  const [localAutoMove, setLocalAutoMove] = useState<boolean>(autoMoveSinglePawn);

  const prevMoveCountRef = useRef<number>(state.moveCount);
  const prevMatchOverRef = useRef<boolean>(state.matchOver);
  const autoMoveFiredRollRef = useRef<number>(-1);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    setLocalAutoMove(autoMoveSinglePawn);
  }, [autoMoveSinglePawn]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => () => clearTimers(), []);

  // Animate pawn hops + event popups/audio whenever moveCount advances
  useEffect(() => {
    if (state.moveCount === prevMoveCountRef.current) {
      setDisplayPawns(state.pawns);
      return;
    }
    prevMoveCountRef.current = state.moveCount;
    clearTimers();

    const lm = state.lastMove;
    if (!lm) {
      setDisplayPawns(state.pawns);
      return;
    }

    // Determine popup: prioritize skipped roll ("No moves." / "Three 6s") or move event popup
    const showPopup = (msg: string | null) => {
      if (!msg) return;
      setPopupText(msg);
      const t = window.setTimeout(() => setPopupText(null), 1900);
      timersRef.current.push(t);
    };

    const finishMoveEffects = () => {
      setDisplayPawns(state.pawns);
      setIsHopping(false);

      if (lm.captured.length > 0) {
        playCapturePopSound(soundEnabled);
        triggerVibration([45, 40, 85]);
        setCaptureFlashTrackIdx(lm.captured[0].trackIndex);
        const ft = window.setTimeout(() => setCaptureFlashTrackIdx(null), 850);
        timersRef.current.push(ft);
      } else if (lm.reachedHome) {
        playHomeSafeChimeSound(soundEnabled);
      }

      if (state.skippedRolls.length > 0) {
        const lastSkip = state.skippedRolls[state.skippedRolls.length - 1];
        showPopup(
          lastSkip.reason === 'three_sixes'
            ? `${lastSkip.color}: Three 6s!`
            : `${lastSkip.color}: No moves.`
        );
      } else if (lm.popupMessage) {
        showPopup(lm.popupMessage);
      }
    };

    if (reduceEffects || lm.fromProg < 0 || lm.toProg <= lm.fromProg) {
      if (lm.fromProg < 0 && lm.toProg >= 0) {
        playPawnStepSound(soundEnabled, 0);
      }
      finishMoveEffects();
      return;
    }

    setIsHopping(true);
    const totalSteps = lm.toProg - lm.fromProg;
    const stepDelay = Math.max(70, Math.min(130, 520 / totalSteps));

    for (let step = 1; step <= totalSteps; step++) {
      const t = window.setTimeout(() => {
        const intermediateProg = lm.fromProg + step;
        playPawnStepSound(soundEnabled, step - 1);
        setDisplayPawns((prev) => ({
          ...prev,
          [lm.slot]: prev[lm.slot].map((val, idx) =>
            idx === lm.pawnIndex ? intermediateProg : val
          ) as [number, number, number, number],
        }));

        if (step === totalSteps) {
          finishMoveEffects();
        }
      }, step * stepDelay);
      timersRef.current.push(t);
    }
  }, [state, soundEnabled, reduceEffects]);

  // Win fanfare + vibration
  useEffect(() => {
    if (state.matchOver && !prevMatchOverRef.current) {
      playFanfareSound(soundEnabled);
      triggerVibration([80, 50, 130]);
    }
    prevMatchOverRef.current = state.matchOver;
  }, [state.matchOver, soundEnabled]);

  const diceRevealed = revealedRollNumber === state.rollNumber;
  const activeTheme = SLOT_THEME[state.currentSlot] ?? SLOT_THEME[1];
  const canRoll = isMyTurn && !state.matchOver && !diceRevealed && !isRolling && !isHopping;
  const canSelectPawn = isMyTurn && !state.matchOver && diceRevealed && !isHopping;

  const handleRollDice = () => {
    if (!canRoll) return;
    playDiceRattleSound(soundEnabled);

    if (reduceEffects) {
      setRevealedRollNumber(state.rollNumber);
      if (state.currentDice === 6 && state.rules.sixGivesExtraTurn) {
        setPopupText('Six! Pick a pawn');
        window.setTimeout(() => setPopupText(null), 1300);
      }
      return;
    }

    setIsRolling(true);
    window.setTimeout(() => {
      setIsRolling(false);
      setRevealedRollNumber(state.rollNumber);
    }, 420);
  };

  // Auto-move when only 1 legal pawn exists (optional setting / quick toggle)
  useEffect(() => {
    if (
      localAutoMove &&
      canSelectPawn &&
      state.legalMoves.length === 1 &&
      autoMoveFiredRollRef.current !== state.rollNumber
    ) {
      autoMoveFiredRollRef.current = state.rollNumber;
      const t = window.setTimeout(() => {
        onMakeMove(String(state.legalMoves[0]));
      }, 360);
      return () => window.clearTimeout(t);
    }
  }, [localAutoMove, canSelectPawn, state.legalMoves, state.rollNumber, onMakeMove]);

  // Precompute grouped pixel coordinates for stacked pawns
  const renderedPawns = useMemo(() => {
    const bucket = new Map<string, Array<{ slot: number; pawnIdx: number; prog: number }>>();
    for (const slot of state.activeSlots) {
      const slotPawns = displayPawns[slot] ?? [-1, -1, -1, -1];
      for (let pawnIdx = 0; pawnIdx < 4; pawnIdx++) {
        const prog = slotPawns[pawnIdx];
        // Yard pawns already have 4 distinct coordinates
        const key =
          prog < 0 ? `yard:${slot}:${pawnIdx}` : getLocationKey(slot, prog);
        const arr = bucket.get(key) ?? [];
        arr.push({ slot, pawnIdx, prog });
        bucket.set(key, arr);
      }
    }

    const items: Array<{
      slot: number;
      pawnIdx: number;
      prog: number;
      x: number;
      y: number;
      scale: number;
      movable: boolean;
    }> = [];

    for (const group of bucket.values()) {
      const count = group.length;
      const scale = count === 1 ? 1 : count === 2 ? 0.82 : 0.72;
      group.forEach((p, idx) => {
        const base = getPawnLogicalPosition(p.slot, p.pawnIdx, p.prog);
        let dx = 0;
        let dy = 0;
        if (count === 2) {
          dx = idx === 0 ? -7 : 7;
        } else if (count === 3) {
          const offsets = [
            { x: 0, y: -7 },
            { x: -7, y: 6 },
            { x: 7, y: 6 },
          ];
          dx = offsets[idx].x;
          dy = offsets[idx].y;
        } else if (count >= 4) {
          const offsets = [
            { x: -7, y: -7 },
            { x: 7, y: -7 },
            { x: -7, y: 7 },
            { x: 7, y: 7 },
          ];
          const chosen = offsets[idx % 4];
          dx = chosen.x;
          dy = chosen.y;
        }
        const movable =
          canSelectPawn &&
          p.slot === state.currentSlot &&
          state.legalMoves.includes(p.pawnIdx);

        items.push({
          ...p,
          x: base.x + dx,
          y: base.y + dy,
          scale,
          movable,
        });
      });
    }

    // Draw movable pawns last so they appear on top of stacks
    items.sort((a, b) => Number(a.movable) - Number(b.movable));
    return items;
  }, [state.activeSlots, displayPawns, canSelectPawn, state.currentSlot, state.legalMoves]);

  const placeLabel = (idx: number) => {
    if (idx === 0) return '1st';
    if (idx === 1) return '2nd';
    if (idx === 2) return '3rd';
    return '4th';
  };

  return (
    <div className="space-y-3.5 relative">
      {/* Checksum Out-of-Sync Banner */}
      {boardOutOfSync && (
        <div
          role="alert"
          className="rounded-xl bg-rose-500/15 border border-rose-500/50 dark:border-rose-400/50 p-3 flex flex-wrap items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2 text-xs sm:text-sm text-rose-800 dark:text-rose-200 font-semibold">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>Boards are out of sync</span>
          </div>
          <div className="flex items-center gap-2">
            {onRequestBoard && (
              <button
                type="button"
                onClick={onRequestBoard}
                className="min-h-[38px] px-3 rounded-lg bg-rose-500 text-white text-xs font-semibold hover:bg-rose-400 flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Request board
              </button>
            )}
            {onSendBoardSync && (
              <button
                type="button"
                onClick={onSendBoardSync}
                className="min-h-[38px] px-3 rounded-lg fog-btn-secondary text-xs font-medium"
              >
                Send mine
              </button>
            )}
          </div>
        </div>
      )}

      {/* Compact Player Status Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {state.activeSlots.map((slot) => {
          const slotTheme = SLOT_THEME[slot] ?? SLOT_THEME[1];
          const pawns = state.pawns[slot] ?? [-1, -1, -1, -1];
          const atHome = pawns.filter((p) => p < 0).length;
          const onTrack = pawns.filter((p) => p >= 0 && p < 56).length;
          const finished = pawns.filter((p) => p === 56).length;
          const finishPos = state.finishOrder.indexOf(slot);
          const isActive = !state.matchOver && state.currentSlot === slot;
          const isYou = slot === localSlot;
          const playerName = rosterNames[slot]?.name || `Player ${slot}`;

          return (
            <div
              key={slot}
              className={`rounded-xl px-2.5 py-2 border transition-colors ${
                isActive
                  ? `${slotTheme.badgeBg} ${slotTheme.borderClass}`
                  : 'fog-subcard'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                    style={{ backgroundColor: slotTheme.fill }}
                    aria-hidden="true"
                  >
                    {LUDO_SYMBOLS[slot]}
                  </span>
                  <span className="text-xs font-semibold fog-text truncate">
                    {playerName}
                  </span>
                </div>
                {finishPos !== -1 ? (
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0 tabular-nums">
                    {placeLabel(finishPos)}
                  </span>
                ) : isYou ? (
                  <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 shrink-0">You</span>
                ) : null}
              </div>

              <div className="mt-1 flex items-center justify-between text-[11px] fog-text-muted tabular-nums">
                <span className={slotTheme.badgeText}>{slotTheme.name}</span>
                <span>
                  H:{atHome} T:{onTrack} D:{finished}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Turn Banner & Event Popups */}
      <div className="rounded-xl fog-subcard px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-3 h-3 rounded-full shrink-0"
            style={{ backgroundColor: activeTheme.fill }}
          />
          <span className="text-xs sm:text-sm font-medium fog-text truncate">
            {state.matchOver
              ? `Match complete · ${state.rankings
                  .map((s, idx) => `${placeLabel(idx)}: ${getColorForSlot(s)}`)
                  .join(' · ')}`
              : state.lastEventMessage}
          </span>
        </div>

        {popupText && (
          <span
            role="status"
            className="text-xs font-bold px-2.5 py-1 rounded-lg bg-amber-400 text-[#0B0E14] shrink-0"
          >
            {popupText}
          </span>
        )}
      </div>

      {/* Auto-skipped Rolls Notice (if opponent had "No moves." / "Three 6s") */}
      {state.skippedRolls.length > 0 && (
        <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 dark:border-amber-400/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
          {state.skippedRolls
            .map(
              (sr) =>
                `${sr.color} (P${sr.slot}) rolled ${sr.dice}: ${
                  sr.reason === 'three_sixes' ? '3 consecutive 6s cancelled' : 'No moves.'
                }`
            )
            .join(' · ')}
        </div>
      )}

      {/* Cross-Shaped 15x15 Ludo Board SVG */}
      <div
        className={
          isFeltTheme
            ? 'mx-auto w-full max-w-[496px] rounded-[24px] p-2.5 sm:p-3 border-2 shadow-2xl'
            : 'mx-auto w-full max-w-[480px]'
        }
        style={
          isFeltTheme
            ? {
                background:
                  'linear-gradient(145deg, #135446 0%, #0F4237 52%, #0B332A 100%)',
                borderColor: '#2DD4BF66',
              }
            : undefined
        }
      >
        <div
          className={`relative w-full aspect-square rounded-2xl overflow-hidden border-2 bg-[#F8FAFC] shadow-xl ${
            isFeltTheme
              ? 'border-dashed border-amber-300/75'
              : 'border-slate-300 dark:border-white/15'
          }`}
        >
          {/* Confetti overlay on win */}
          {state.matchOver && !reduceEffects && (
            <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
              {CONFETTI_PIECES.map((c) => (
                <span
                  key={c.id}
                  className="absolute top-0 w-2 h-3 rounded-xs animate-bounce"
                  style={{
                    left: `${c.left}%`,
                    backgroundColor: c.color,
                    animationDelay: `${c.delay}ms`,
                    transform: `rotate(${c.rotate}deg)`,
                  }}
                />
              ))}
            </div>
          )}

          <svg
            viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
            className="w-full h-full select-none block"
            role="img"
            aria-label="Ludo board"
          >
          <defs>
            {[1, 2, 3, 4].map((slot) => {
              const t = SLOT_THEME[slot];
              return (
                <radialGradient key={slot} id={`pawn-grad-${slot}`} cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor={t.light} />
                  <stop offset="55%" stopColor={t.fill} />
                  <stop offset="100%" stopColor={t.dark} />
                </radialGradient>
              );
            })}
            <filter id="pawn-shadow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="2.5" stdDeviation="2.2" floodColor="#0F172A" floodOpacity="0.45" />
            </filter>
          </defs>

          {/* Base White Background */}
          <rect x="0" y="0" width={VIEW_SIZE} height={VIEW_SIZE} fill="#F8FAFC" />

          {/* Four 6x6 Home Corner Bases */}
          {[
            { slot: 1, x: 0, y: 0 },
            { slot: 2, x: 360, y: 0 },
            { slot: 3, x: 360, y: 360 },
            { slot: 4, x: 0, y: 360 },
          ].map(({ slot, x, y }) => {
            const theme = SLOT_THEME[slot];
            const spots = HOME_YARD_SPOTS[slot];
            const active = state.activeSlots.includes(slot);
            return (
              <g key={slot} opacity={active ? 1 : 0.45}>
                <rect x={x} y={y} width={240} height={240} fill={theme.fill} stroke="#334155" strokeWidth="2" />
                <rect
                  x={x + 36}
                  y={y + 36}
                  width={168}
                  height={168}
                  rx="20"
                  fill="#FFFFFF"
                  stroke="#1E293B"
                  strokeWidth="1.5"
                />
                {spots.map((pt, idx) => (
                  <circle
                    key={idx}
                    cx={pt.x}
                    cy={pt.y}
                    r={18}
                    fill={theme.light}
                    fillOpacity="0.45"
                    stroke={theme.fill}
                    strokeWidth="2.5"
                  />
                ))}
                {/* Corner symbol watermark */}
                <text
                  x={x + 120}
                  y={y + 126}
                  textAnchor="middle"
                  fontSize="22"
                  fontWeight="700"
                  fill={theme.fill}
                  fillOpacity="0.22"
                >
                  {LUDO_SYMBOLS[slot]}
                </text>
              </g>
            );
          })}

          {/* 52 Outer Track Squares */}
          {OUTER_TRACK_CELLS.map(([col, row], idx) => {
            const x = col * CELL;
            const y = row * CELL;
            const startSlot =
              idx === 0 ? 1 : idx === 13 ? 2 : idx === 26 ? 3 : idx === 39 ? 4 : null;
            const isStar = LUDO_STAR_TRACK_INDICES.has(idx);
            const isSafe = LUDO_SAFE_TRACK_INDICES.has(idx);
            const fillColor = startSlot
              ? SLOT_THEME[startSlot].fill
              : isStar
                ? '#FEF3C7'
                : '#FFFFFF';

            return (
              <g key={idx}>
                <rect
                  x={x}
                  y={y}
                  width={CELL}
                  height={CELL}
                  fill={fillColor}
                  stroke="#94A3B8"
                  strokeWidth="1"
                />
                {isSafe && (
                  <rect
                    x={x + 2}
                    y={y + 2}
                    width={CELL - 4}
                    height={CELL - 4}
                    fill="none"
                    stroke={startSlot ? '#FFFFFF' : '#F59E0B'}
                    strokeOpacity={startSlot ? 0.65 : 0.75}
                    strokeWidth="1.5"
                    rx="4"
                  />
                )}
                {startSlot && (
                  <text
                    x={x + CELL / 2}
                    y={y + CELL / 2 + 5}
                    textAnchor="middle"
                    fontSize="15"
                    fontWeight="800"
                    fill="#FFFFFF"
                  >
                    {LUDO_SYMBOLS[startSlot]}
                  </text>
                )}
                {isStar && (
                  <text
                    x={x + CELL / 2}
                    y={y + CELL / 2 + 6}
                    textAnchor="middle"
                    fontSize="18"
                    fontWeight="700"
                    fill="#D97706"
                  >
                    ★
                  </text>
                )}
              </g>
            );
          })}

          {/* 4 Colored Home Columns (5 squares each) */}
          {[1, 2, 3, 4].map((slot) =>
            HOME_COLUMN_CELLS[slot].map(([col, row], idx) => (
              <rect
                key={`${slot}-${idx}`}
                x={col * CELL}
                y={row * CELL}
                width={CELL}
                height={CELL}
                fill={SLOT_THEME[slot].fill}
                fillOpacity="0.88"
                stroke="#475569"
                strokeWidth="1"
              />
            ))
          )}

          {/* Center 3x3 Finish Triangles */}
          <g>
            {/* Red Left Triangle */}
            <polygon points="240,240 300,300 240,360" fill={SLOT_THEME[1].fill} stroke="#1E293B" strokeWidth="1.5" />
            {/* Green Top Triangle */}
            <polygon points="240,240 360,240 300,300" fill={SLOT_THEME[2].fill} stroke="#1E293B" strokeWidth="1.5" />
            {/* Yellow Right Triangle */}
            <polygon points="360,240 360,360 300,300" fill={SLOT_THEME[3].fill} stroke="#1E293B" strokeWidth="1.5" />
            {/* Blue Bottom Triangle */}
            <polygon points="240,360 300,300 360,360" fill={SLOT_THEME[4].fill} stroke="#1E293B" strokeWidth="1.5" />
            <circle cx="300" cy="300" r="14" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.5" />
            <text x="300" y="304" textAnchor="middle" fontSize="11" fontWeight="800" fill="#0F172A">
              FIN
            </text>
          </g>

          {/* Capture Flash Ring */}
          {captureFlashTrackIdx !== null && OUTER_TRACK_CELLS[captureFlashTrackIdx] && (
            <circle
              cx={cellCenter(
                OUTER_TRACK_CELLS[captureFlashTrackIdx][0],
                OUTER_TRACK_CELLS[captureFlashTrackIdx][1]
              ).x}
              cy={cellCenter(
                OUTER_TRACK_CELLS[captureFlashTrackIdx][0],
                OUTER_TRACK_CELLS[captureFlashTrackIdx][1]
              ).y}
              r={24}
              fill="none"
              stroke="#F43F5E"
              strokeWidth="4"
              strokeOpacity="0.9"
            />
          )}

          {/* Pawns (Glossy + Shadow + Color-Blind Symbol + Pulsing Movable Ring) */}
          {renderedPawns.map((p) => {
            const theme = SLOT_THEME[p.slot] ?? SLOT_THEME[1];
            const radius = 14 * p.scale;

            return (
              <g
                key={`${p.slot}-${p.pawnIdx}`}
                transform={`translate(${p.x}, ${p.y})`}
                onClick={() => {
                  if (p.movable) {
                    onMakeMove(String(p.pawnIdx));
                  }
                }}
                style={{ cursor: p.movable ? 'pointer' : 'default' }}
                role={p.movable ? 'button' : undefined}
                aria-label={
                  p.movable
                    ? `Move ${theme.name} pawn ${p.pawnIdx + 1}`
                    : `${theme.name} pawn ${p.pawnIdx + 1}`
                }
              >
                {/* Larger invisible hit target for easy phone tapping */}
                {p.movable && <circle r={22} fill="transparent" />}

                {/* Pulsing ring for legal moves */}
                {p.movable && (
                  <circle
                    r={radius + 5}
                    fill="none"
                    stroke="#0F172A"
                    strokeWidth="3"
                    strokeDasharray="4 3"
                    className={reduceEffects ? '' : 'animate-pulse'}
                  />
                )}
                {p.movable && (
                  <circle
                    r={radius + 3}
                    fill="none"
                    stroke={theme.ring}
                    strokeWidth="2.5"
                  />
                )}

                {/* Glossy pawn disk with shadow */}
                <circle
                  r={radius}
                  fill={`url(#pawn-grad-${p.slot})`}
                  stroke={p.movable ? '#FFFFFF' : theme.stroke}
                  strokeWidth={p.movable ? 2.5 : 1.8}
                  filter="url(#pawn-shadow)"
                />

                {/* Top specular gloss highlight */}
                <ellipse
                  cx={-radius * 0.25}
                  cy={-radius * 0.3}
                  rx={radius * 0.42}
                  ry={radius * 0.24}
                  fill="#FFFFFF"
                  fillOpacity="0.45"
                />

                {/* Color-blind symbol / pawn number */}
                <text
                  y={radius * 0.34}
                  textAnchor="middle"
                  fontSize={Math.round(11 * p.scale)}
                  fontWeight="800"
                  fill="#FFFFFF"
                  stroke="#0F172A"
                  strokeWidth="0.6"
                  paintOrder="stroke"
                >
                  {p.pawnIdx + 1}
                </text>
              </g>
            );
          })}
          </svg>
        </div>
      </div>

      {/* 3D Fair Dice & Roll Controls */}
      <div className="rounded-2xl fog-subcard p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <DiceCube3D
            value={state.currentDice}
            rolling={isRolling}
            revealed={diceRevealed || state.matchOver}
            accentColor={activeTheme.fill}
          />
          <div>
            <div className="text-sm font-bold fog-text flex items-center gap-2">
              {state.matchOver ? (
                <span>Game Over</span>
              ) : isRolling ? (
                <span>Rolling fair dice…</span>
              ) : diceRevealed ? (
                <span className="tabular-nums">
                  Rolled {state.currentDice} · Tap a glowing pawn
                </span>
              ) : (
                <span>
                  {isMyTurn
                    ? `${activeTheme.name}'s turn — Tap Roll`
                    : `Waiting for ${rosterNames[state.currentSlot]?.name || activeTheme.name}`}
                </span>
              )}
            </div>
            <div className="text-xs fog-text-muted tabular-nums mt-0.5">
              Roll #{state.rollNumber} · Seeded fair dice (P1 {LUDO_SYMBOLS[1]} P2 {LUDO_SYMBOLS[2]}{' '}
              {state.activeSlots.includes(3) ? `P3 ${LUDO_SYMBOLS[3]} ` : ''}
              {state.activeSlots.includes(4) ? `P4 ${LUDO_SYMBOLS[4]}` : ''})
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!state.matchOver && (
            <button
              type="button"
              disabled={!canRoll}
              onClick={handleRollDice}
              className="min-h-[48px] px-5 rounded-xl bg-amber-400 text-[#0B0E14] font-bold text-sm flex items-center gap-2 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.97] transition-all whitespace-nowrap shrink-0"
            >
              <Dices className="w-4 h-4" />
              {diceRevealed ? `Rolled ${state.currentDice}` : 'Roll'}
            </button>
          )}
        </div>
      </div>

      {/* Quick Pawn Picker Buttons for Thumb Accessibility + Auto-move Toggle */}
      {!state.matchOver && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {[0, 1, 2, 3].map((pawnIdx) => {
              const legal = canSelectPawn && state.legalMoves.includes(pawnIdx);
              const prog = state.pawns[state.currentSlot]?.[pawnIdx] ?? -1;
              return (
                <button
                  key={pawnIdx}
                  type="button"
                  disabled={!legal}
                  onClick={() => onMakeMove(String(pawnIdx))}
                  className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold tabular-nums transition-all ${
                    legal
                      ? `${activeTheme.badgeBg} ${activeTheme.borderClass} fog-text hover:brightness-110 active:scale-[0.97]`
                      : 'fog-subcard fog-text-muted opacity-60 cursor-not-allowed'
                  }`}
                >
                  Pawn #{pawnIdx + 1}{' '}
                  <span className="text-[10px] opacity-80">
                    ({prog < 0 ? 'Home' : prog === 56 ? 'Done' : `${prog}/56`})
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={localAutoMove}
            onClick={() => setLocalAutoMove((v) => !v)}
            className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors shrink-0 ${
              localAutoMove
                ? 'bg-teal-500/15 border-teal-500/50 text-teal-700 dark:text-teal-300'
                : 'fog-subcard fog-text-muted hover:opacity-90'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            Auto-move: {localAutoMove ? 'ON' : 'OFF'}
          </button>
        </div>
      )}

      {/* House Rules & Debug/Test Helpers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="rounded-xl fog-subcard overflow-hidden">
          <button
            type="button"
            onClick={() => setShowRulesDrawer((v) => !v)}
            className="w-full min-h-[44px] px-3.5 flex items-center justify-between text-xs font-medium fog-text-secondary hover:opacity-85"
          >
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              House Rules
            </span>
            {showRulesDrawer ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRulesDrawer && (
            <div className="px-2 pb-2">
              <LudoHouseRulesPanel rules={state.rules} editable={false} />
            </div>
          )}
        </div>

        <div className="rounded-xl fog-subcard overflow-hidden">
          <button
            type="button"
            onClick={() => setShowDebugDrawer((v) => !v)}
            className="w-full min-h-[44px] px-3.5 flex items-center justify-between text-xs font-medium fog-text-secondary hover:opacity-85"
          >
            <span className="flex items-center gap-1.5">
              <Wrench className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Debug &amp; Test Mode
            </span>
            {showDebugDrawer ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showDebugDrawer && (
            <div className="px-3.5 pb-3 pt-1 border-t border-[var(--fog-border)] space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2 font-mono text-[11px] fog-text-secondary tabular-nums">
                <div>Seed: {state.seed}</div>
                <div>Roll #: {state.rollNumber}</div>
                <div>Dice: {state.currentDice}</div>
                <div>Chk: {state.checksum}</div>
              </div>
              <div className="font-mono text-[11px] fog-text-muted break-all">
                Last M packet: {lastMovePacket ?? 'None yet'}
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {onTogglePlayAllSides && (
                  <button
                    type="button"
                    onClick={onTogglePlayAllSides}
                    className={`min-h-[38px] px-3 rounded-lg border text-xs font-semibold transition-colors ${
                      playAllSides
                        ? 'bg-amber-400/15 border-amber-500 text-amber-700 dark:text-amber-300'
                        : 'fog-btn-secondary'
                    }`}
                  >
                    Play all sides: {playAllSides ? 'ON' : 'OFF'}
                  </button>
                )}
                {onSendBoardSync && (
                  <button
                    type="button"
                    onClick={onSendBoardSync}
                    className="min-h-[38px] px-3 rounded-lg fog-btn-secondary text-xs font-medium"
                  >
                    Send Board (B)
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

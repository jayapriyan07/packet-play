import {
  type LudoCaptureEvent,
  type LudoColor,
  type LudoConfig,
  type LudoHouseRules,
  type LudoSkippedRoll,
  type LudoState,
  DEFAULT_LUDO_RULES,
} from './types';

export const LUDO_COLORS: Record<number, LudoColor> = {
  1: 'Red',
  2: 'Green',
  3: 'Yellow',
  4: 'Blue',
};

export const LUDO_SYMBOLS: Record<number, string> = {
  1: '▲',
  2: '■',
  3: '★',
  4: '◆',
};

export const LUDO_START_TRACK_INDEX: Record<number, number> = {
  1: 0,  // Red: (6, 1)
  2: 13, // Green: (1, 8)
  3: 26, // Yellow: (8, 13)
  4: 39, // Blue: (13, 6)
};

// 4 Start squares (0, 13, 26, 39) and 4 Star squares (8, 21, 34, 47)
export const LUDO_SAFE_TRACK_INDICES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);
export const LUDO_STAR_TRACK_INDICES = new Set<number>([8, 21, 34, 47]);

/**
 * Deterministic 32-bit PRNG (mulberry32).
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Computes the fair dice value (1..6) for a given 1-based rollNumber from seed.
 */
export function getDiceForRollNumber(seed: number, rollNumber: number): number {
  const rng = mulberry32(seed >>> 0);
  const steps = Math.max(1, rollNumber);
  let val = 1;
  for (let i = 0; i < steps; i++) {
    val = Math.floor(rng() * 6) + 1;
  }
  return val;
}

export function getColorForSlot(slot: number): LudoColor {
  return LUDO_COLORS[slot] ?? 'Red';
}

export function getTrackIndex(slot: number, progress: number): number {
  if (progress < 0 || progress > 50) return -1;
  const start = LUDO_START_TRACK_INDEX[slot] ?? 0;
  return (start + progress) % 52;
}

export function isSafeTrackIndex(trackIdx: number): boolean {
  return trackIdx >= 0 && LUDO_SAFE_TRACK_INDICES.has(trackIdx);
}

export function computeLudoPawnChecksum(
  pawns: Record<number, [number, number, number, number]>,
  activeSlots: number[]
): string {
  const orderedSlots = [...activeSlots].sort((a, b) => a - b);
  const canonical = orderedSlots
    .map((slot) => `${slot}:${(pawns[slot] ?? [-1, -1, -1, -1]).join(',')}`)
    .join(';');

  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(6, '0').slice(0, 6);
}

/**
 * Compact serialization for B|gameId|seq|compact|chk board resync packets.
 */
export function encodeLudoBoardCompact(state: LudoState): string {
  const pawnsStr = [1, 2, 3, 4]
    .map((s) => (state.pawns[s] ?? [-1, -1, -1, -1]).join(','))
    .join(';');
  return [
    pawnsStr,
    `a${state.activeSlots.join(',')}`,
    `c${state.currentSlot}`,
    `r${state.rollNumber}`,
    `x${state.consecutiveSixes}`,
    `f${state.finishOrder.join(',')}`,
  ].join('~');
}

export function decodeLudoBoardCompact(
  compact: string,
  seed: number,
  rules: LudoHouseRules
): LudoState | null {
  const segs = compact.split('~');
  if (segs.length < 6) return null;
  const pawnGroups = segs[0].split(';');
  if (pawnGroups.length !== 4) return null;

  const pawns: Record<number, [number, number, number, number]> = {
    1: [-1, -1, -1, -1],
    2: [-1, -1, -1, -1],
    3: [-1, -1, -1, -1],
    4: [-1, -1, -1, -1],
  };

  for (let s = 1; s <= 4; s++) {
    const nums = pawnGroups[s - 1].split(',').map(Number);
    if (nums.length !== 4 || nums.some((n) => !Number.isInteger(n) || n < -1 || n > 56)) {
      return null;
    }
    pawns[s] = [nums[0], nums[1], nums[2], nums[3]];
  }

  const activeSlots = segs[1]
    .slice(1)
    .split(',')
    .map(Number)
    .filter((n) => n >= 1 && n <= 4);
  if (activeSlots.length < 2) return null;

  const currentSlot = Number(segs[2].slice(1));
  const rollNumber = Number(segs[3].slice(1));
  const consecutiveSixes = Number(segs[4].slice(1));
  const finishOrder = segs[5]
    .slice(1)
    .split(',')
    .filter(Boolean)
    .map(Number);

  if (!activeSlots.includes(currentSlot) || !Number.isInteger(rollNumber) || rollNumber < 1) {
    return null;
  }

  const currentDice = getDiceForRollNumber(seed, rollNumber);
  const unfinished = activeSlots.filter((s) => !finishOrder.includes(s));
  const matchOver = unfinished.length <= 1;
  const rankings = matchOver ? [...finishOrder, ...unfinished] : [];
  const winnerSlot = matchOver ? rankings[0] ?? null : null;

  const legalMoves = matchOver
    ? []
    : getLegalPawnMoves(pawns, activeSlots, currentSlot, currentDice, rules);

  return {
    seed,
    rules,
    activeSlots,
    pawns,
    currentSlot,
    rollNumber,
    currentDice,
    consecutiveSixes: Number.isInteger(consecutiveSixes) ? consecutiveSixes : 0,
    legalMoves,
    finishOrder,
    skippedRolls: [],
    lastMove: null,
    lastEventMessage: 'Board resynced from snapshot.',
    moveCount: 0,
    matchOver,
    winnerSlot,
    rankings,
    checksum: computeLudoPawnChecksum(pawns, activeSlots),
  };
}

function hasOpponentBlockOnTrack(
  pawns: Record<number, [number, number, number, number]>,
  activeSlots: number[],
  movingSlot: number,
  trackIndex: number
): boolean {
  if (trackIndex < 0) return false;
  for (const oppSlot of activeSlots) {
    if (oppSlot === movingSlot) continue;
    let countOnSquare = 0;
    for (const pProg of pawns[oppSlot] ?? []) {
      if (pProg >= 0 && pProg <= 50 && getTrackIndex(oppSlot, pProg) === trackIndex) {
        countOnSquare += 1;
      }
    }
    if (countOnSquare >= 2) return true;
  }
  return false;
}

export function getDestinationProgress(
  fromProg: number,
  dice: number,
  rules: LudoHouseRules
): number | null {
  if (fromProg === 56) return null;
  if (fromProg === -1) {
    if (rules.needSixToLeaveHome && dice !== 6) return null;
    return 0;
  }
  const target = fromProg + dice;
  if (target > 56) {
    if (rules.exactRollToFinish) return null;
    return 56;
  }
  return target;
}

export function getLegalPawnMoves(
  pawns: Record<number, [number, number, number, number]>,
  activeSlots: number[],
  slot: number,
  dice: number,
  rules: LudoHouseRules
): number[] {
  const slotPawns = pawns[slot];
  if (!slotPawns) return [];
  const legal: number[] = [];

  for (let i = 0; i < 4; i++) {
    const prog = slotPawns[i];
    const dest = getDestinationProgress(prog, dice, rules);
    if (dest === null) continue;

    if (rules.blocksEnabled) {
      if (prog === -1) {
        const startIdx = getTrackIndex(slot, 0);
        if (hasOpponentBlockOnTrack(pawns, activeSlots, slot, startIdx)) {
          continue;
        }
      } else {
        let blocked = false;
        const maxTrackStep = Math.min(dest, 50);
        for (let step = prog + 1; step <= maxTrackStep; step++) {
          const trackIdx = getTrackIndex(slot, step);
          if (hasOpponentBlockOnTrack(pawns, activeSlots, slot, trackIdx)) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;
      }
    }

    legal.push(i);
  }

  return legal;
}

function getNextUnfinishedSlot(
  activeSlots: number[],
  finishOrder: number[],
  fromSlot: number
): number {
  const idx = activeSlots.indexOf(fromSlot);
  const startOffset = idx === -1 ? 0 : idx;
  for (let offset = 1; offset <= activeSlots.length; offset++) {
    const candidate = activeSlots[(startOffset + offset) % activeSlots.length];
    if (!finishOrder.includes(candidate)) {
      return candidate;
    }
  }
  return activeSlots[0] ?? 1;
}

function advanceToNextActionableRoll(params: {
  seed: number;
  rules: LudoHouseRules;
  activeSlots: number[];
  pawns: Record<number, [number, number, number, number]>;
  finishOrder: number[];
  startingSlot: number;
  startingRollNumber: number;
  startingConsecSixes: number;
}): {
  currentSlot: number;
  rollNumber: number;
  currentDice: number;
  consecutiveSixes: number;
  legalMoves: number[];
  skippedRolls: LudoSkippedRoll[];
} {
  let slot = params.startingSlot;
  let rollNum = params.startingRollNumber;
  let consecSixes = params.startingConsecSixes;
  const skippedRolls: LudoSkippedRoll[] = [];

  // Guard against infinite skip loops on impossible states
  for (let guard = 0; guard < 240; guard++) {
    const dice = getDiceForRollNumber(params.seed, rollNum);

    if (params.rules.threeSixesCancelTurn && dice === 6 && consecSixes >= 2) {
      skippedRolls.push({
        slot,
        color: getColorForSlot(slot),
        rollNumber: rollNum,
        dice,
        reason: 'three_sixes',
      });
      slot = getNextUnfinishedSlot(params.activeSlots, params.finishOrder, slot);
      consecSixes = 0;
      rollNum += 1;
      continue;
    }

    const legal = getLegalPawnMoves(params.pawns, params.activeSlots, slot, dice, params.rules);
    if (legal.length === 0) {
      skippedRolls.push({
        slot,
        color: getColorForSlot(slot),
        rollNumber: rollNum,
        dice,
        reason: 'no_moves',
      });
      slot = getNextUnfinishedSlot(params.activeSlots, params.finishOrder, slot);
      consecSixes = 0;
      rollNum += 1;
      continue;
    }

    return {
      currentSlot: slot,
      rollNumber: rollNum,
      currentDice: dice,
      consecutiveSixes: consecSixes,
      legalMoves: legal,
      skippedRolls,
    };
  }

  return {
    currentSlot: slot,
    rollNumber: rollNum,
    currentDice: getDiceForRollNumber(params.seed, rollNum),
    consecutiveSixes: consecSixes,
    legalMoves: [],
    skippedRolls,
  };
}

export function createInitialLudoState(config?: LudoConfig): LudoState {
  const seed = (config?.seed ?? 135792468) >>> 0;
  const rules: LudoHouseRules = config?.rules
    ? { ...config.rules }
    : { ...DEFAULT_LUDO_RULES };

  const activeSlots =
    config?.activeSlots && config.activeSlots.length >= 2
      ? [...config.activeSlots].sort((a, b) => a - b)
      : [1, 2];

  if (config?.syncAnchorCompact) {
    const anchored = decodeLudoBoardCompact(config.syncAnchorCompact, seed, rules);
    if (anchored) return anchored;
  }

  const pawns: Record<number, [number, number, number, number]> = {
    1: [-1, -1, -1, -1],
    2: [-1, -1, -1, -1],
    3: [-1, -1, -1, -1],
    4: [-1, -1, -1, -1],
  };

  const firstRoll = advanceToNextActionableRoll({
    seed,
    rules,
    activeSlots,
    pawns,
    finishOrder: [],
    startingSlot: activeSlots[0] ?? 1,
    startingRollNumber: 1,
    startingConsecSixes: 0,
  });

  const skipSummary =
    firstRoll.skippedRolls.length > 0
      ? `${firstRoll.skippedRolls
          .map(
            (s) =>
              `${s.color} (P${s.slot}) rolled ${s.dice} — ${
                s.reason === 'three_sixes' ? 'three 6s cancelled' : 'no moves'
              }`
          )
          .join(' · ')}. `
      : '';

  return {
    seed,
    rules,
    activeSlots,
    pawns,
    currentSlot: firstRoll.currentSlot,
    rollNumber: firstRoll.rollNumber,
    currentDice: firstRoll.currentDice,
    consecutiveSixes: firstRoll.consecutiveSixes,
    legalMoves: firstRoll.legalMoves,
    finishOrder: [],
    skippedRolls: firstRoll.skippedRolls,
    lastMove: null,
    lastEventMessage: `${skipSummary}${getColorForSlot(firstRoll.currentSlot)} (Player ${firstRoll.currentSlot}) starts — tap Roll.`,
    moveCount: 0,
    matchOver: false,
    winnerSlot: null,
    rankings: [],
    checksum: computeLudoPawnChecksum(pawns, activeSlots),
  };
}

export function applyLudoPawnMove(state: LudoState, pawnIndex: number): LudoState {
  if (state.matchOver) return state;

  const slot = state.currentSlot;
  const color = getColorForSlot(slot);
  const dice = state.currentDice;
  const rules = state.rules;
  const fromProg = state.pawns[slot][pawnIndex];
  const toProg = getDestinationProgress(fromProg, dice, rules);
  if (toProg === null) return state;

  const nextPawns: Record<number, [number, number, number, number]> = {
    1: [...state.pawns[1]] as [number, number, number, number],
    2: [...state.pawns[2]] as [number, number, number, number],
    3: [...state.pawns[3]] as [number, number, number, number],
    4: [...state.pawns[4]] as [number, number, number, number],
  };
  nextPawns[slot][pawnIndex] = toProg;

  // Capture check on shared outer track
  const captured: LudoCaptureEvent[] = [];
  if (rules.captureOpponentPawns && toProg >= 0 && toProg <= 50) {
    const trackIdx = getTrackIndex(slot, toProg);
    if (!isSafeTrackIndex(trackIdx)) {
      for (const oppSlot of state.activeSlots) {
        if (oppSlot === slot) continue;
        for (let oppIdx = 0; oppIdx < 4; oppIdx++) {
          const oppProg = nextPawns[oppSlot][oppIdx];
          if (
            oppProg >= 0 &&
            oppProg <= 50 &&
            getTrackIndex(oppSlot, oppProg) === trackIdx
          ) {
            nextPawns[oppSlot][oppIdx] = -1;
            captured.push({ slot: oppSlot, pawnIndex: oppIdx, trackIndex: trackIdx });
          }
        }
      }
    }
  }

  const reachedHome = toProg === 56;
  const nextFinishOrder = [...state.finishOrder];
  const slotAllHome = nextPawns[slot].every((p) => p === 56);
  if (slotAllHome && !nextFinishOrder.includes(slot)) {
    nextFinishOrder.push(slot);
  }

  const unfinishedSlots = state.activeSlots.filter((s) => !nextFinishOrder.includes(s));
  const matchOver = unfinishedSlots.length <= 1;

  let popupMessage: string | null = null;
  if (captured.length > 0) {
    popupMessage = 'Captured!';
  } else if (reachedHome) {
    popupMessage = 'Home safe!';
  } else if (dice === 6 && rules.sixGivesExtraTurn && !slotAllHome) {
    popupMessage = 'Six! Roll again!';
  }

  if (matchOver) {
    const rankings = [...nextFinishOrder, ...unfinishedSlots];
    const winnerSlot = rankings[0] ?? slot;
    const winnerColor = getColorForSlot(winnerSlot);

    return {
      ...state,
      pawns: nextPawns,
      finishOrder: nextFinishOrder,
      legalMoves: [],
      skippedRolls: [],
      lastMove: {
        slot,
        color,
        pawnIndex,
        dice,
        rollNumber: state.rollNumber,
        fromProg,
        toProg,
        captured,
        reachedHome,
        extraTurn: false,
        popupMessage,
      },
      lastEventMessage: `${winnerColor} (Player ${winnerSlot}) wins the match!`,
      moveCount: state.moveCount + 1,
      matchOver: true,
      winnerSlot,
      rankings,
      checksum: computeLudoPawnChecksum(nextPawns, state.activeSlots),
    };
  }

  const earnedExtraTurn =
    !slotAllHome &&
    ((dice === 6 && rules.sixGivesExtraTurn) ||
      (captured.length > 0 && rules.captureGivesExtraTurn) ||
      (reachedHome && rules.finishGivesExtraTurn));

  const nextStartingSlot = earnedExtraTurn
    ? slot
    : getNextUnfinishedSlot(state.activeSlots, nextFinishOrder, slot);
  const nextStartingConsecSixes =
    earnedExtraTurn && dice === 6 ? state.consecutiveSixes + 1 : 0;

  const nextTurn = advanceToNextActionableRoll({
    seed: state.seed,
    rules,
    activeSlots: state.activeSlots,
    pawns: nextPawns,
    finishOrder: nextFinishOrder,
    startingSlot: nextStartingSlot,
    startingRollNumber: state.rollNumber + 1,
    startingConsecSixes: nextStartingConsecSixes,
  });

  const notes: string[] = [];
  if (fromProg === -1) {
    notes.push(`${color} brought pawn #${pawnIndex + 1} out on ${dice}.`);
  } else {
    notes.push(`${color} moved pawn #${pawnIndex + 1} (${dice}).`);
  }
  if (captured.length > 0) {
    notes.push(`Captured ${captured.map((c) => getColorForSlot(c.slot)).join(', ')}!`);
  }
  if (reachedHome) {
    notes.push(slotAllHome ? `${color} finished all 4 pawns!` : 'Home safe!');
  }
  if (nextTurn.skippedRolls.length > 0) {
    for (const s of nextTurn.skippedRolls) {
      notes.push(
        s.reason === 'three_sixes'
          ? `${s.color} rolled a 3rd 6 — turn cancelled.`
          : `${s.color} rolled ${s.dice} — No moves.`
      );
    }
  } else if (earnedExtraTurn) {
    notes.push(`${color} plays again.`);
  }

  return {
    ...state,
    pawns: nextPawns,
    currentSlot: nextTurn.currentSlot,
    rollNumber: nextTurn.rollNumber,
    currentDice: nextTurn.currentDice,
    consecutiveSixes: nextTurn.consecutiveSixes,
    legalMoves: nextTurn.legalMoves,
    finishOrder: nextFinishOrder,
    skippedRolls: nextTurn.skippedRolls,
    lastMove: {
      slot,
      color,
      pawnIndex,
      dice,
      rollNumber: state.rollNumber,
      fromProg,
      toProg,
      captured,
      reachedHome,
      extraTurn: earnedExtraTurn,
      popupMessage,
    },
    lastEventMessage: notes.join(' '),
    moveCount: state.moveCount + 1,
    matchOver: false,
    winnerSlot: null,
    rankings: [],
    checksum: computeLudoPawnChecksum(nextPawns, state.activeSlots),
  };
}

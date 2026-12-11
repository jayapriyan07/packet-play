export type LudoColor = 'Red' | 'Green' | 'Yellow' | 'Blue';

export interface LudoHouseRules {
  needSixToLeaveHome: boolean;   // default ON
  sixGivesExtraTurn: boolean;    // default ON
  threeSixesCancelTurn: boolean; // default ON
  captureOpponentPawns: boolean; // default ON
  captureGivesExtraTurn: boolean;// default OFF
  blocksEnabled: boolean;        // default OFF
  exactRollToFinish: boolean;    // default ON
  finishGivesExtraTurn: boolean; // default OFF
}

export const DEFAULT_LUDO_RULES: LudoHouseRules = {
  needSixToLeaveHome: true,
  sixGivesExtraTurn: true,
  threeSixesCancelTurn: true,
  captureOpponentPawns: true,
  captureGivesExtraTurn: false,
  blocksEnabled: false,
  exactRollToFinish: true,
  finishGivesExtraTurn: false,
};

export function encodeLudoRulesFlags(rules: LudoHouseRules): string {
  return [
    rules.needSixToLeaveHome ? '1' : '0',
    rules.sixGivesExtraTurn ? '1' : '0',
    rules.threeSixesCancelTurn ? '1' : '0',
    rules.captureOpponentPawns ? '1' : '0',
    rules.captureGivesExtraTurn ? '1' : '0',
    rules.blocksEnabled ? '1' : '0',
    rules.exactRollToFinish ? '1' : '0',
    rules.finishGivesExtraTurn ? '1' : '0',
  ].join(',');
}

export function decodeLudoRulesFlags(flags: string): LudoHouseRules | null {
  const parts = flags.split(',').map((s) => s.trim());
  if (parts.length !== 8) return null;
  return {
    needSixToLeaveHome: parts[0] !== '0',
    sixGivesExtraTurn: parts[1] !== '0',
    threeSixesCancelTurn: parts[2] !== '0',
    captureOpponentPawns: parts[3] !== '0',
    captureGivesExtraTurn: parts[4] === '1',
    blocksEnabled: parts[5] === '1',
    exactRollToFinish: parts[6] !== '0',
    finishGivesExtraTurn: parts[7] === '1',
  };
}

export interface LudoCaptureEvent {
  slot: number;
  pawnIndex: number;
  trackIndex: number;
}

export interface LudoSkippedRoll {
  slot: number;
  color: LudoColor;
  rollNumber: number;
  dice: number;
  reason: 'no_moves' | 'three_sixes';
}

export interface LudoLastMoveInfo {
  slot: number;
  color: LudoColor;
  pawnIndex: number;
  dice: number;
  rollNumber: number;
  fromProg: number;
  toProg: number;
  captured: LudoCaptureEvent[];
  reachedHome: boolean;
  extraTurn: boolean;
  popupMessage: string | null;
}

export interface LudoState {
  seed: number;
  rules: LudoHouseRules;
  activeSlots: number[]; // e.g. [1, 2] or [1, 2, 3, 4]
  /**
   * Pawn progress per slot (1..4), 4 pawns each:
   * -1 = home yard
   * 0..50 = shared 52-square outer track
   * 51..55 = colored home column
   * 56 = center finish
   */
  pawns: Record<number, [number, number, number, number]>;
  currentSlot: number;
  rollNumber: number;
  currentDice: number;
  consecutiveSixes: number;
  legalMoves: number[]; // pawn indices 0..3 that can legally move on currentDice
  finishOrder: number[]; // slots in order of completion (1st, 2nd, 3rd...)
  skippedRolls: LudoSkippedRoll[]; // auto-skipped rolls since last actual move (or start)
  lastMove: LudoLastMoveInfo | null;
  lastEventMessage: string;
  moveCount: number;
  matchOver: boolean;
  winnerSlot: number | null;
  rankings: number[]; // full ordered slots once matchOver
  checksum: string;
}

export interface LudoConfig {
  seed?: number;
  rules?: LudoHouseRules;
  activeSlots?: number[];
  syncAnchorCompact?: string;
}

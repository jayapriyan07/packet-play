export type CarromColor = 'white' | 'black' | 'queen';
export type CarromTeam = 'A' | 'B';

export interface CarromPiece {
  id: string;
  color: CarromColor;
  x: number;
  y: number;
}

export interface PocketEvent {
  pieceId: string;
  color: CarromColor | 'striker';
  pocket: 0 | 1 | 2 | 3;
  step: number;
}

export interface SimulateResult {
  pieces: CarromPiece[];
  pocketEvents: PocketEvent[];
  strikerTouchedPiece: boolean;
  strikerPocketed: boolean;
  strikerLeftBoard: boolean;
  hitCenterPieces: boolean;
  steps: number;
  frames: Array<{
    striker: { x: number; y: number; active: boolean };
    pieces: CarromPiece[];
  }>;
}

export interface CarromHouseRules {
  queenCoverRequired: boolean;
  foulPenaltyReturnsPiece: boolean;
  opponentPieceEndsTurn: boolean;
  lastPieceAfterQueen: boolean;
  winningPoints: 15 | 25 | 1; // 1 = single board
  breakMustHitCenter: boolean;
  doubles: boolean;
}

export const DEFAULT_CARROM_RULES: CarromHouseRules = {
  queenCoverRequired: true,
  foulPenaltyReturnsPiece: true,
  opponentPieceEndsTurn: true,
  lastPieceAfterQueen: true,
  winningPoints: 25,
  breakMustHitCenter: true,
  doubles: false,
};

export function encodeCarromRulesFlags(rules: CarromHouseRules): string {
  return [
    rules.queenCoverRequired ? '1' : '0',
    rules.foulPenaltyReturnsPiece ? '1' : '0',
    rules.opponentPieceEndsTurn ? '1' : '0',
    rules.lastPieceAfterQueen ? '1' : '0',
    String(rules.winningPoints),
    rules.breakMustHitCenter ? '1' : '0',
    rules.doubles ? '1' : '0',
  ].join(',');
}

export function decodeCarromRulesFlags(flags: string): CarromHouseRules | null {
  const parts = flags.split(',').map((s) => s.trim());
  if (parts.length !== 7) return null;
  const wp = Number(parts[4]);
  const winningPoints: 15 | 25 | 1 = wp === 15 ? 15 : wp === 1 ? 1 : 25;
  return {
    queenCoverRequired: parts[0] !== '0',
    foulPenaltyReturnsPiece: parts[1] !== '0',
    opponentPieceEndsTurn: parts[2] !== '0',
    lastPieceAfterQueen: parts[3] !== '0',
    winningPoints,
    breakMustHitCenter: parts[5] !== '0',
    doubles: parts[6] === '1',
  };
}

export interface CarromBoardSummary {
  boardNumber: number;
  winnerTeam: CarromTeam;
  winnerColor: 'white' | 'black';
  opponentPiecesLeft: number;
  queenPoints: number;
  boardPoints: number;
  totalMatchScores: { A: number; B: number };
  nextBreakingSlot: number;
}

export interface CarromState {
  boardNumber: number;
  playerCount: 2 | 4;
  whiteTeam: CarromTeam; // Team A = slots 1 (& 3), Team B = slots 2 (& 4)
  turnOrder: number[];
  currentSlot: number;
  isBreakShot: boolean;
  breakAttempts: number;
  pieces: CarromPiece[];
  owedPieces: { A: number; B: number };
  queenState: 'on_board' | 'pending_cover' | 'covered';
  queenHolderTeam: CarromTeam | null;
  queenHolderSlot: number | null;
  matchScores: { A: number; B: number };
  boardOver: boolean;
  matchOver: boolean;
  winnerTeam: CarromTeam | null;
  lastBoardSummary: CarromBoardSummary | null;
  lastEventMessage: string;
  rules: CarromHouseRules;
  shotCount: number;
  checksum: string;
}

export interface ParsedCarromShot {
  kind: 'shot' | 'next_board';
  slot?: number;
  sx?: number;
  sy?: number;
  vx?: number;
  vy?: number;
  boardNumber?: number;
}

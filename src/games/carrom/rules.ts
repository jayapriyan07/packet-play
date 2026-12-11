import { createInitialRack, placePieceNearCenter } from './physics';
import {
  type CarromBoardSummary,
  type CarromColor,
  type CarromHouseRules,
  type CarromPiece,
  type CarromState,
  type CarromTeam,
  DEFAULT_CARROM_RULES,
  type SimulateResult,
} from './types';

const ALL_WHITE_IDS = ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8', 'w9'];
const ALL_BLACK_IDS = ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9'];

export function getTeamForSlot(slot: number): CarromTeam {
  return slot === 1 || slot === 3 ? 'A' : 'B';
}

export function getTeamColor(team: CarromTeam, whiteTeam: CarromTeam): 'white' | 'black' {
  return team === whiteTeam ? 'white' : 'black';
}

export function getSlotColor(slot: number, whiteTeam: CarromTeam): 'white' | 'black' {
  return getTeamColor(getTeamForSlot(slot), whiteTeam);
}

export function computeCarromChecksum(state: Omit<CarromState, 'checksum'>): string {
  const sortedPieces = [...state.pieces]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((p) => `${p.id}:${Math.round(p.x * 10)},${Math.round(p.y * 10)}`)
    .join(';');

  const canonical = [
    `b=${state.boardNumber}`,
    `wt=${state.whiteTeam}`,
    `cur=${state.currentSlot}`,
    `brk=${state.isBreakShot ? 1 : 0}:${state.breakAttempts}`,
    `sc=${state.matchScores.A},${state.matchScores.B}`,
    `ow=${state.owedPieces.A},${state.owedPieces.B}`,
    `q=${state.queenState}:${state.queenHolderTeam ?? '-'}:${state.queenHolderSlot ?? 0}`,
    `end=${state.boardOver ? 1 : 0}:${state.matchOver ? 1 : 0}:${state.winnerTeam ?? '-'}`,
    `p=${sortedPieces}`,
  ].join('|');

  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function withChecksum(base: Omit<CarromState, 'checksum'>): CarromState {
  return {
    ...base,
    checksum: computeCarromChecksum(base),
  };
}

export function createInitialCarromState(
  rules: CarromHouseRules = DEFAULT_CARROM_RULES,
  playerCountOverride?: 2 | 4
): CarromState {
  const playerCount: 2 | 4 = playerCountOverride ?? (rules.doubles ? 4 : 2);
  const turnOrder = playerCount === 4 ? [1, 2, 3, 4] : [1, 2];

  return withChecksum({
    boardNumber: 1,
    playerCount,
    whiteTeam: 'A',
    turnOrder,
    currentSlot: turnOrder[0],
    isBreakShot: true,
    breakAttempts: 0,
    pieces: createInitialRack(),
    owedPieces: { A: 0, B: 0 },
    queenState: 'on_board',
    queenHolderTeam: null,
    queenHolderSlot: null,
    matchScores: { A: 0, B: 0 },
    boardOver: false,
    matchOver: false,
    winnerTeam: null,
    lastBoardSummary: null,
    lastEventMessage: 'Board 1: Player 1 breaks with White.',
    rules: { ...rules },
    shotCount: 0,
  });
}

function getNextTurnSlot(turnOrder: number[], currentSlot: number): number {
  const idx = turnOrder.indexOf(currentSlot);
  if (idx === -1) return turnOrder[0];
  return turnOrder[(idx + 1) % turnOrder.length];
}

function getReturnedPocketedPieceId(
  piecesOnBoard: CarromPiece[],
  color: 'white' | 'black'
): string | null {
  const onBoardSet = new Set(piecesOnBoard.map((p) => p.id));
  const pool = color === 'white' ? ALL_WHITE_IDS : ALL_BLACK_IDS;
  return pool.find((id) => !onBoardSet.has(id)) ?? null;
}

function getTurnOrderStartingAt(playerCount: 2 | 4, startSlot: number): number[] {
  const base = playerCount === 4 ? [1, 2, 3, 4] : [1, 2];
  const idx = base.indexOf(startSlot);
  if (idx <= 0) return base;
  return [...base.slice(idx), ...base.slice(0, idx)];
}

export function startNextBoard(prevState: CarromState): CarromState {
  if (!prevState.boardOver || prevState.matchOver || !prevState.lastBoardSummary) {
    return prevState;
  }

  const nextBreakingSlot = prevState.lastBoardSummary.nextBreakingSlot;
  // Loser of the board breaks the next board taking White, so colors swap whenever loser was Black
  const loserTeam: CarromTeam = prevState.lastBoardSummary.winnerTeam === 'A' ? 'B' : 'A';
  const nextWhiteTeam: CarromTeam = loserTeam;
  const nextTurnOrder = getTurnOrderStartingAt(prevState.playerCount, nextBreakingSlot);

  return withChecksum({
    ...prevState,
    boardNumber: prevState.boardNumber + 1,
    whiteTeam: nextWhiteTeam,
    turnOrder: nextTurnOrder,
    currentSlot: nextBreakingSlot,
    isBreakShot: true,
    breakAttempts: 0,
    pieces: createInitialRack(),
    owedPieces: { A: 0, B: 0 },
    queenState: 'on_board',
    queenHolderTeam: null,
    queenHolderSlot: null,
    boardOver: false,
    lastBoardSummary: null,
    lastEventMessage: `Board ${prevState.boardNumber + 1}: Player ${nextBreakingSlot} breaks with White.`,
  });
}

function countColor(pieces: CarromPiece[], color: CarromColor): number {
  return pieces.filter((p) => p.color === color).length;
}

/**
 * Pure Carrom rules engine applied deterministically after each simulated shot.
 */
export function applyShotRules(
  prevState: CarromState,
  simResult: SimulateResult
): CarromState {
  if (prevState.boardOver || prevState.matchOver) {
    return prevState;
  }

  const rules = prevState.rules;
  const activeSlot = prevState.currentSlot;
  const activeTeam = getTeamForSlot(activeSlot);
  const oppTeam: CarromTeam = activeTeam === 'A' ? 'B' : 'A';
  const activeColor = getTeamColor(activeTeam, prevState.whiteTeam);
  const oppColor = activeColor === 'white' ? 'black' : 'white';
  const nextSlot = getNextTurnSlot(prevState.turnOrder, activeSlot);

  const isFoul = simResult.strikerPocketed || simResult.strikerLeftBoard;

  // 1. Break shot check (when breakMustHitCenter is ON)
  if (prevState.isBreakShot && rules.breakMustHitCenter && !isFoul && !simResult.hitCenterPieces) {
    const attempts = prevState.breakAttempts + 1;
    if (attempts < 3) {
      return withChecksum({
        ...prevState,
        pieces: simResult.pieces,
        breakAttempts: attempts,
        shotCount: prevState.shotCount + 1,
        lastEventMessage: `Break shot did not hit center pieces. Retake (${attempts}/3).`,
      });
    }
    return withChecksum({
      ...prevState,
      pieces: simResult.pieces,
      isBreakShot: false,
      breakAttempts: 0,
      currentSlot: nextSlot,
      shotCount: prevState.shotCount + 1,
      lastEventMessage: `3 missed break shots. Turn passes to Player ${nextSlot}.`,
    });
  }

  // 2. Foul handling: striker pocketed or striker left board
  if (isFoul) {
    let nextPieces = [...simResult.pieces];

    // All pieces pocketed in this shot return to the center
    for (const evt of simResult.pocketEvents) {
      if (evt.color === 'striker') continue;
      nextPieces = placePieceNearCenter(nextPieces, evt.pieceId, evt.color);
    }

    let nextQueenState = prevState.queenState;
    let nextQueenHolderTeam = prevState.queenHolderTeam;
    let nextQueenHolderSlot = prevState.queenHolderSlot;

    // If queen was pending cover during a foul, queen returns to center
    if (prevState.queenState === 'pending_cover') {
      nextPieces = placePieceNearCenter(nextPieces, 'queen', 'queen');
      nextQueenState = 'on_board';
      nextQueenHolderTeam = null;
      nextQueenHolderSlot = null;
    }

    const nextOwed = { ...prevState.owedPieces };
    let penaltyNote = '';

    if (rules.foulPenaltyReturnsPiece) {
      const returnId = getReturnedPocketedPieceId(nextPieces, activeColor);
      if (returnId) {
        nextPieces = placePieceNearCenter(nextPieces, returnId, activeColor);
        penaltyNote = ' 1 pocketed piece returned to center.';
      } else {
        nextOwed[activeTeam] += 1;
        penaltyNote = ` Owed pieces: ${nextOwed[activeTeam]}.`;
      }
    }

    return withChecksum({
      ...prevState,
      pieces: nextPieces,
      isBreakShot: false,
      breakAttempts: 0,
      owedPieces: nextOwed,
      queenState: nextQueenState,
      queenHolderTeam: nextQueenHolderTeam,
      queenHolderSlot: nextQueenHolderSlot,
      currentSlot: nextSlot,
      shotCount: prevState.shotCount + 1,
      lastEventMessage: `Foul (${
        simResult.strikerPocketed ? 'striker pocketed' : 'striker left board'
      })!${penaltyNote} Turn passes to Player ${nextSlot}.`,
    });
  }

  // 3. Striker touched no piece (non-foul)
  if (!simResult.strikerTouchedPiece && simResult.pocketEvents.length === 0) {
    let nextPieces = [...simResult.pieces];
    let nextQueenState = prevState.queenState;
    let nextQueenHolderTeam = prevState.queenHolderTeam;
    let nextQueenHolderSlot = prevState.queenHolderSlot;
    let msg = `Striker touched no piece. Turn passes to Player ${nextSlot}.`;

    if (prevState.queenState === 'pending_cover') {
      nextPieces = placePieceNearCenter(nextPieces, 'queen', 'queen');
      nextQueenState = 'on_board';
      nextQueenHolderTeam = null;
      nextQueenHolderSlot = null;
      msg = `Failed to cover the queen! Queen returns to center. Turn passes to Player ${nextSlot}.`;
    }

    return withChecksum({
      ...prevState,
      pieces: nextPieces,
      isBreakShot: false,
      breakAttempts: 0,
      queenState: nextQueenState,
      queenHolderTeam: nextQueenHolderTeam,
      queenHolderSlot: nextQueenHolderSlot,
      currentSlot: nextSlot,
      shotCount: prevState.shotCount + 1,
      lastEventMessage: msg,
    });
  }

  // 4. Process pocket events in order (non-foul)
  let nextPieces = [...simResult.pieces];
  const ownPocketed: Array<{ id: string; color: CarromColor }> = [];
  const oppPocketed: Array<{ id: string; color: CarromColor }> = [];
  let queenPocketedThisShot = false;

  for (const evt of simResult.pocketEvents) {
    if (evt.color === 'queen') {
      queenPocketedThisShot = true;
    } else if (evt.color === activeColor) {
      ownPocketed.push({ id: evt.pieceId, color: evt.color });
    } else if (evt.color === oppColor) {
      oppPocketed.push({ id: evt.pieceId, color: evt.color });
    }
  }

  // Pay back any owed pieces first
  const nextOwed = { ...prevState.owedPieces };
  const countedOwnPocketed: Array<{ id: string; color: CarromColor }> = [];
  let returnedOwedCount = 0;

  for (const ownItem of ownPocketed) {
    if (rules.foulPenaltyReturnsPiece && nextOwed[activeTeam] > 0) {
      nextPieces = placePieceNearCenter(nextPieces, ownItem.id, ownItem.color);
      nextOwed[activeTeam] -= 1;
      returnedOwedCount += 1;
    } else {
      countedOwnPocketed.push(ownItem);
    }
  }

  // Queen pocketing and cover tracking
  let nextQueenState = prevState.queenState;
  let nextQueenHolderTeam = prevState.queenHolderTeam;
  let nextQueenHolderSlot = prevState.queenHolderSlot;
  let failedQueenCover = false;

  if (prevState.queenState === 'pending_cover') {
    if (countedOwnPocketed.length >= 1) {
      nextQueenState = 'covered';
      nextQueenHolderTeam = activeTeam;
      nextQueenHolderSlot = activeSlot;
    } else {
      // Failed to cover on the very next shot
      nextPieces = placePieceNearCenter(nextPieces, 'queen', 'queen');
      nextQueenState = 'on_board';
      nextQueenHolderTeam = null;
      nextQueenHolderSlot = null;
      failedQueenCover = true;
    }
  } else if (queenPocketedThisShot) {
    if (!rules.queenCoverRequired) {
      nextQueenState = 'covered';
      nextQueenHolderTeam = activeTeam;
      nextQueenHolderSlot = activeSlot;
    } else if (countedOwnPocketed.length >= 1) {
      nextQueenState = 'covered';
      nextQueenHolderTeam = activeTeam;
      nextQueenHolderSlot = activeSlot;
    } else {
      nextQueenState = 'pending_cover';
      nextQueenHolderTeam = activeTeam;
      nextQueenHolderSlot = activeSlot;
    }
  }

  // Last piece rule: cannot win board while queen is still on board or uncovered
  let returnedLastPiecePenalty = false;
  if (rules.lastPieceAfterQueen) {
    const remainingOwnAfterShot = countColor(nextPieces, activeColor);
    const queenIsUncovered = nextQueenState !== 'covered';
    if (remainingOwnAfterShot === 0 && queenIsUncovered && countedOwnPocketed.length > 0) {
      const lastOwn = countedOwnPocketed.pop()!;
      nextPieces = placePieceNearCenter(nextPieces, lastOwn.id, lastOwn.color);
      returnedLastPiecePenalty = true;
      // If queen was also pending cover from this shot or earlier, return queen too?
      // If queen was pocketed this shot with last piece, covered case handled above.
      // If queen was still on board, only the last piece returns to center as penalty.
    }
  }

  // 5. Check board end (player has pocketed all their pieces AND queen is covered)
  const remainingWhite = countColor(nextPieces, 'white');
  const remainingBlack = countColor(nextPieces, 'black');
  const queenCoveredOrNotNeeded =
    nextQueenState === 'covered' || !rules.lastPieceAfterQueen;

  let boardWinnerTeam: CarromTeam | null = null;
  if (remainingWhite === 0 && queenCoveredOrNotNeeded) {
    boardWinnerTeam = prevState.whiteTeam;
  } else if (remainingBlack === 0 && queenCoveredOrNotNeeded) {
    boardWinnerTeam = prevState.whiteTeam === 'A' ? 'B' : 'A';
  }

  if (boardWinnerTeam) {
    const winnerColor = getTeamColor(boardWinnerTeam, prevState.whiteTeam);
    const opponentPiecesLeft =
      winnerColor === 'white' ? remainingBlack : remainingWhite;
    const preScore = prevState.matchScores[boardWinnerTeam];
    const queenBonusEligible =
      nextQueenState === 'covered' &&
      nextQueenHolderTeam === boardWinnerTeam &&
      preScore < 22;
    const queenPoints = queenBonusEligible ? 3 : 0;
    const boardPoints = opponentPiecesLeft + queenPoints;

    const nextMatchScores = {
      ...prevState.matchScores,
      [boardWinnerTeam]: preScore + boardPoints,
    };

    const matchWon =
      rules.winningPoints === 1 || nextMatchScores[boardWinnerTeam] >= rules.winningPoints;

    const loserTeam: CarromTeam = boardWinnerTeam === 'A' ? 'B' : 'A';
    // Loser breaks next board; in 4-player, first slot of losing team (2 or 1)
    const nextBreakingSlot =
      prevState.playerCount === 4
        ? loserTeam === 'A'
          ? 1
          : 2
        : loserTeam === 'A'
          ? 1
          : 2;

    const summary: CarromBoardSummary = {
      boardNumber: prevState.boardNumber,
      winnerTeam: boardWinnerTeam,
      winnerColor,
      opponentPiecesLeft,
      queenPoints,
      boardPoints,
      totalMatchScores: nextMatchScores,
      nextBreakingSlot,
    };

    return withChecksum({
      ...prevState,
      pieces: nextPieces,
      isBreakShot: false,
      breakAttempts: 0,
      owedPieces: nextOwed,
      queenState: nextQueenState,
      queenHolderTeam: nextQueenHolderTeam,
      queenHolderSlot: nextQueenHolderSlot,
      matchScores: nextMatchScores,
      boardOver: true,
      matchOver: matchWon,
      winnerTeam: matchWon ? boardWinnerTeam : null,
      lastBoardSummary: summary,
      shotCount: prevState.shotCount + 1,
      lastEventMessage: matchWon
        ? `Team ${boardWinnerTeam} (${winnerColor}) wins the match ${nextMatchScores[boardWinnerTeam]}–${nextMatchScores[loserTeam]}!`
        : `Board ${prevState.boardNumber} won by ${winnerColor} (+${boardPoints} pts).`,
    });
  }

  // 6. Determine turn continuation
  let keepTurn = false;
  if (failedQueenCover || returnedLastPiecePenalty) {
    keepTurn = false;
  } else if (nextQueenState === 'pending_cover') {
    keepTurn = true;
  } else if (countedOwnPocketed.length >= 1) {
    keepTurn = true;
  } else if (oppPocketed.length >= 1 && !rules.opponentPieceEndsTurn) {
    keepTurn = true;
  }

  const nextCurrentSlot = keepTurn ? activeSlot : nextSlot;

  // Build concise status message
  const notes: string[] = [];
  if (returnedOwedCount > 0) {
    notes.push(`${returnedOwedCount} owed piece returned to center.`);
  }
  if (returnedLastPiecePenalty) {
    notes.push('Last piece returned to center (queen must be pocketed & covered first).');
  }
  if (failedQueenCover) {
    notes.push('Queen not covered — returned to center.');
  } else if (nextQueenState === 'pending_cover') {
    notes.push('Cover the queen!');
  } else if (queenPocketedThisShot && nextQueenState === 'covered') {
    notes.push('Queen pocketed and covered!');
  } else if (
    prevState.queenState === 'pending_cover' &&
    nextQueenState === 'covered'
  ) {
    notes.push('Queen covered!');
  }

  if (notes.length === 0) {
    if (countedOwnPocketed.length > 0) {
      notes.push(`Pocketed ${countedOwnPocketed.length} ${activeColor}. Play again.`);
    } else if (oppPocketed.length > 0) {
      notes.push(
        rules.opponentPieceEndsTurn
          ? `Opponent piece pocketed. Turn passes to Player ${nextCurrentSlot}.`
          : `Opponent piece pocketed. Keep playing.`
      );
    } else {
      notes.push(`Turn passes to Player ${nextCurrentSlot}.`);
    }
  }

  return withChecksum({
    ...prevState,
    pieces: nextPieces,
    isBreakShot: false,
    breakAttempts: 0,
    owedPieces: nextOwed,
    queenState: nextQueenState,
    queenHolderTeam: nextQueenHolderTeam,
    queenHolderSlot: nextQueenHolderSlot,
    currentSlot: nextCurrentSlot,
    shotCount: prevState.shotCount + 1,
    lastEventMessage: notes.join(' '),
  });
}

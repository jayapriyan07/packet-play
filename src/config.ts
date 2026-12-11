import { type CarromHouseRules, DEFAULT_CARROM_RULES } from './games/carrom/types';
import { DEFAULT_LUDO_RULES, type LudoHouseRules } from './games/ludo/types';
import type { SeriesConfig, SeriesKind, SeriesPacketSpec } from './packet';
import {
  DEFAULT_VOUCHER_EXPIRY_DAYS,
  type VoucherMode,
  type VoucherMultiRule,
} from './vouchers/types';

export const VERSION = '1.0.0';

/**
 * SHA-256 hex digest of "bestie-bash-v1:" + developer code.
 * Replace "YOUR_HASH" before publishing a build with Developer access enabled.
 */
export const DEVELOPER_CODE_HASH = 'YOUR_HASH';

export const DEVELOPER_CODE_PREFIX = 'bestie-bash-v1:';
export const RULE_MISMATCH_ERROR = "Ignored: rules don't match this app version.";

export interface LockedRulesConfig {
  ticTacToe: {
    boardSize: 3;
    winLength: 3;
    allowDraw: true;
  };
  carrom: CarromHouseRules;
  ludo: LudoHouseRules;
  series: {
    kind: SeriesKind;
    targetWins: number;
    bestOf?: number;
    options: ReadonlyArray<{
      kind: SeriesKind;
      label: string;
      targetWins: number;
      bestOf?: number;
    }>;
  };
  voucher: {
    enabled: boolean;
    paused: boolean;
    mode: VoucherMode;
    prizeChoiceMode: VoucherMode;
    expiryDays: number;
    multiRule: VoucherMultiRule;
  };
}

export const RULES_CONFIG: Readonly<LockedRulesConfig> = {
  ticTacToe: {
    boardSize: 3,
    winLength: 3,
    allowDraw: true,
  },
  carrom: {
    ...DEFAULT_CARROM_RULES,
    queenCoverRequired: true,
    foulPenaltyReturnsPiece: true,
    opponentPieceEndsTurn: true,
    lastPieceAfterQueen: true,
    winningPoints: 25,
    breakMustHitCenter: true,
    doubles: false,
  },
  ludo: {
    ...DEFAULT_LUDO_RULES,
    needSixToLeaveHome: true,
    sixGivesExtraTurn: true,
    threeSixesCancelTurn: true,
    captureOpponentPawns: true,
    captureGivesExtraTurn: false,
    blocksEnabled: false,
    exactRollToFinish: true,
    finishGivesExtraTurn: false,
  },
  series: {
    kind: 'single',
    targetWins: 1,
    options: [{ kind: 'single', label: 'Single game', targetWins: 1 }],
  },
  voucher: {
    enabled: true,
    paused: false,
    mode: 'choose',
    prizeChoiceMode: 'choose',
    expiryDays: DEFAULT_VOUCHER_EXPIRY_DAYS,
    multiRule: 'each_loser',
  },
};

export interface DevRuleOverrides {
  carrom?: CarromHouseRules;
  ludo?: LudoHouseRules;
  series?: SeriesConfig;
  voucher?: {
    paused: boolean;
    mode: VoucherMode;
    expiryDays: number;
    multiRule: VoucherMultiRule;
  };
}

const DEV_UNLOCKED_KEY = 'bestie_dev_unlocked_v1';
const DEV_RULES_KEY = 'bestie_dev_rules_v1';

export function isDevModeUnlocked(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(DEV_UNLOCKED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setDevModeUnlocked(unlocked: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (unlocked) {
      localStorage.setItem(DEV_UNLOCKED_KEY, '1');
    } else {
      localStorage.removeItem(DEV_UNLOCKED_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadDevRuleOverrides(): DevRuleOverrides {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(DEV_RULES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as DevRuleOverrides;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveDevRuleOverrides(overrides: DevRuleOverrides): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(DEV_RULES_KEY, JSON.stringify(overrides));
  } catch {
    // Ignore storage errors
  }
}

export function clearDevRuleOverrides(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(DEV_RULES_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function clearDeveloperStorage(): void {
  setDevModeUnlocked(false);
  clearDevRuleOverrides();
}

export function getActiveRoomRules(devUnlocked = isDevModeUnlocked()): {
  carrom: CarromHouseRules;
  ludo: LudoHouseRules;
  series: SeriesConfig;
  voucher: {
    paused: boolean;
    mode: VoucherMode;
    expiryDays: number;
    multiRule: VoucherMultiRule;
  };
} {
  if (!devUnlocked) {
    return {
      carrom: { ...RULES_CONFIG.carrom },
      ludo: { ...RULES_CONFIG.ludo },
      series: {
        kind: RULES_CONFIG.series.kind,
        targetWins: RULES_CONFIG.series.targetWins,
        bestOf: RULES_CONFIG.series.bestOf,
      },
      voucher: {
        paused: RULES_CONFIG.voucher.paused,
        mode: RULES_CONFIG.voucher.mode,
        expiryDays: RULES_CONFIG.voucher.expiryDays,
        multiRule: RULES_CONFIG.voucher.multiRule,
      },
    };
  }

  const overrides = loadDevRuleOverrides();
  return {
    carrom: { ...RULES_CONFIG.carrom, ...(overrides.carrom ?? {}) },
    ludo: { ...RULES_CONFIG.ludo, ...(overrides.ludo ?? {}) },
    series: overrides.series ?? {
      kind: RULES_CONFIG.series.kind,
      targetWins: RULES_CONFIG.series.targetWins,
      bestOf: RULES_CONFIG.series.bestOf,
    },
    voucher: {
      paused: overrides.voucher?.paused ?? RULES_CONFIG.voucher.paused,
      mode: overrides.voucher?.mode ?? RULES_CONFIG.voucher.mode,
      expiryDays: overrides.voucher?.expiryDays ?? RULES_CONFIG.voucher.expiryDays,
      multiRule: overrides.voucher?.multiRule ?? RULES_CONFIG.voucher.multiRule,
    },
  };
}

export async function computeDeveloperCodeDigest(
  code: string,
  expectedPrefix = DEVELOPER_CODE_PREFIX
): Promise<string> {
  const input = `${expectedPrefix}${code}`;
  const bytes = new TextEncoder().encode(input);
  if (typeof crypto === 'undefined' || !crypto.subtle?.digest) {
    throw new Error('Web Crypto digest is unavailable in this environment.');
  }
  const digestBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digestBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifyDeveloperCode(
  code: string,
  expectedHash: string = DEVELOPER_CODE_HASH
): Promise<boolean> {
  const normalizedTarget = expectedHash.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(normalizedTarget)) {
    return false;
  }
  try {
    const computed = await computeDeveloperCodeDigest(code);
    return computed === normalizedTarget;
  } catch {
    return false;
  }
}

export function doesCarromRulesMatchConfig(
  decoded: CarromHouseRules,
  expected: CarromHouseRules = RULES_CONFIG.carrom
): boolean {
  return (
    decoded.queenCoverRequired === expected.queenCoverRequired &&
    decoded.foulPenaltyReturnsPiece === expected.foulPenaltyReturnsPiece &&
    decoded.opponentPieceEndsTurn === expected.opponentPieceEndsTurn &&
    decoded.lastPieceAfterQueen === expected.lastPieceAfterQueen &&
    decoded.winningPoints === expected.winningPoints &&
    decoded.breakMustHitCenter === expected.breakMustHitCenter
  );
}

export function doesLudoRulesMatchConfig(
  decoded: LudoHouseRules,
  expected: LudoHouseRules = RULES_CONFIG.ludo
): boolean {
  return (
    decoded.needSixToLeaveHome === expected.needSixToLeaveHome &&
    decoded.sixGivesExtraTurn === expected.sixGivesExtraTurn &&
    decoded.threeSixesCancelTurn === expected.threeSixesCancelTurn &&
    decoded.captureOpponentPawns === expected.captureOpponentPawns &&
    decoded.captureGivesExtraTurn === expected.captureGivesExtraTurn &&
    decoded.blocksEnabled === expected.blocksEnabled &&
    decoded.exactRollToFinish === expected.exactRollToFinish &&
    decoded.finishGivesExtraTurn === expected.finishGivesExtraTurn
  );
}

export function doesSeriesMatchConfig(
  spec: SeriesPacketSpec | undefined,
  expected: { kind: SeriesKind; targetWins: number } = RULES_CONFIG.series
): boolean {
  const actualKind: SeriesKind = spec?.kind ?? 'single';
  const actualTargetWins = spec?.targetWins ?? 1;
  return actualKind === expected.kind && actualTargetWins === expected.targetWins;
}

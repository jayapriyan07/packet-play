import { carromPlugin } from './carrom';
import { ludoPlugin } from './ludo';
import { ticTacToePlugin } from './ticTacToe';
import type { GamePlugin } from './types';

// Register all games in one central list so new games can be added easily.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const GAME_REGISTRY: GamePlugin<any>[] = [ticTacToePlugin, carromPlugin, ludoPlugin];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getGamePlugin(gameTypeId: string): GamePlugin<any> | undefined {
  return GAME_REGISTRY.find((game) => game.id === gameTypeId);
}

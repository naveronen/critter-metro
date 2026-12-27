import type { AnimalType, GameState } from '@critter-metro/engine';

export type PhoneAction =
  | { type: 'join'; name: string; animal?: AnimalType }
  | { type: 'startGame' }
  | { type: 'addBot' }
  | { type: 'selectTile'; idx: number }
  | { type: 'redrawHand' }
  | { type: 'preview'; q: number; r: number; rot?: number }
  | { type: 'rotate'; delta?: number }
  | { type: 'confirmPlace' }
  | { type: 'placeConductor'; optionIndex: number | null }
  | { type: 'hoverConductor'; index: number }
  | { type: 'playAgain' };

export type WireMessage =
  | { type: 'state'; state: GameState; hoveredConductorIdx: number }
  | { type: 'action'; clientId: string; action: PhoneAction }
  | { type: 'clientDisconnected'; clientId: string };

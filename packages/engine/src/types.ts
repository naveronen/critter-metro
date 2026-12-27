export type EdgeType = 'track' | 'park' | 'plain';
export type CenterType = 'none' | 'station' | 'landmark';
export type LandmarkType = 'ferris' | 'clock' | 'zoo' | 'aquarium';
export type AnimalType = 'fox' | 'bunny' | 'frog' | 'bear' | 'cat' | 'penguin';
export type FeatureType = 'track' | 'park' | 'landmark';
export type TrackEndpoint = number | 'center';

export interface TileTemplate {
  id: string;
  short: string;
  icon: string;
  name: string;
  count: number;
  edges: [EdgeType, EdgeType, EdgeType, EdgeType, EdgeType, EdgeType];
  trackGroups: TrackEndpoint[][];
  parkGroups: number[][];
  center: CenterType;
  landmarkType?: LandmarkType;
}

export interface TileInstance extends Omit<TileTemplate, 'count'> {
  uid: number;
}

export interface PlacedConductor {
  playerId: number;
  featureType: FeatureType;
  groupIdx: number;
}

export interface BoardCell {
  q: number;
  r: number;
  tile: TileInstance;
  rot: number;
  conductors: PlacedConductor[];
}

export interface MissionDef {
  id: string;
  title: string;
  desc: string;
  pts: number;
}

export interface PlayerStats {
  loopsCompleted: number;
  longestLine: number;
  parksCompleted: number;
  linesCompleted: number;
  landmarksCompleted: number;
  conductorsPlaced: number;
}

export interface PlayerState {
  id: number;
  clientId: string;
  name: string;
  animal: AnimalType;
  color: string;
  soft: string;
  isBot: boolean;
  connected: boolean;
  score: number;
  conductors: number;
  hand: TileInstance[];
  missionIds: string[];
  stats: PlayerStats;
}

export interface TileSelection {
  source: 'hand' | 'market';
  idx: number;
}

export interface PlacementPreview {
  q: number;
  r: number;
  rot: number;
}

export interface ConductorOption {
  pinNum: number;
  featureType: FeatureType;
  groupIdx: number;
  dir: number;
  label: string;
}

export interface TrainAnimData {
  id: string;
  waypoints: Array<{ x: number; y: number }>;
  isLoop: boolean;
  color: string;
  passengers: [AnimalType, AnimalType];
  speed: number;
}

export interface ParkAnimData {
  id: string;
  spots: Array<{ x: number; y: number }>;
  critters: Array<{ animal: AnimalType; color: string; speed: number }>;
}

export interface LandmarkAnimData {
  id: string;
  x: number;
  y: number;
  color: string;
  animal: AnimalType;
  icon: string;
}

export interface CelebrationEvent {
  seq: number;
  kind: FeatureType;
  title: string;
  subtitle: string;
  color: string;
  mainAnimal: AnimalType;
  friends: [AnimalType, AnimalType];
  landmarkIcon: string;
}

export interface ScorePopupEvent {
  seq: number;
  x: number;
  y: number;
  text: string;
  color: string;
}

export interface LobbyPlayer {
  clientId: string;
  name: string;
  animal: AnimalType;
  color: string;
  soft: string;
  isBot: boolean;
  connected: boolean;
}

export type GamePhase = 'lobby' | 'place' | 'conductor' | 'gameover';

export interface GameState {
  phase: GamePhase;
  lobbyPlayers: LobbyPlayer[];
  players: PlayerState[];
  currentPlayer: number;
  totalTurns: number;
  turnsLeft: number;
  deck: TileInstance[];
  market: TileInstance[];
  board: Record<string, BoardCell>;
  selection: TileSelection;
  preview: PlacementPreview | null;
  lastPlacedKey: string | null;
  trains: TrainAnimData[];
  parkAnims: ParkAnimData[];
  landmarkAnims: LandmarkAnimData[];
  completedFeatureKeys: string[];
  celebrations: CelebrationEvent[];
  popups: ScorePopupEvent[];
  toast: { seq: number; text: string } | null;
  nextEventSeq: number;
}

// Shapes of the JSON the server sends (see docs/api.md). Types only: nothing here exists at runtime.

export type Resource = "BRICK" | "ENERGY" | "GLASS" | "HEAT" | "WIFI";
export type TileResource = Resource | "PARK";
export type Colour = "Blue" | "Red" | "Orange" | "Yellow";
export type Resources = Record<Resource, number>;
export type DevKind = "KNIGHT" | "VICTORY_POINT" | "ROAD_BUILDING" | "YEAR_OF_PLENTY" | "MONOPOLY";
export type Phase = "SETUP" | "ROLL" | "DISCARD" | "MOVE_GEESE" | "STEAL" | "ACTION" | "TRADE_RESPONSE" | "GAME_OVER";
export type Difficulty = "easy" | "normal" | "hard";

export interface Tile { id: number; resource: TileResource; value: number | null }
export interface Vertex { id: number; owner: Colour; type: "B" | "H" | "T" }
export interface RoadPiece { id: number; owner: Colour }
export interface Port { edge: number; a: number; b: number; rate: number; resource: Resource | null }

export interface Builder {
  colour: Colour;
  points: number;
  hiddenPoints: number;
  roadLength: number;
  knights: number;
  devCount: number;
  devCards: Record<DevKind, number>;
  resources: Resources;
}

export interface Legal {
  vertices?: number[];
  roll?: boolean;
  play?: DevKind[];
  discard?: number;
  tiles?: number[];
  victims?: Colour[];
  residences?: number[];
  roads?: number[];
  improve?: number[];
  bank?: Resource[];
  tradePartners?: Colour[];
  bankRates?: Record<Resource, number>;
  devBuy?: boolean;
  freeRoads?: number;
  endTurn?: boolean;
  respond?: boolean;
}

export interface Costs {
  road: Partial<Resources>;
  basement: Partial<Resources>;
  house: Partial<Resources>;
  tower: Partial<Resources>;
  devCard: Partial<Resources>;
  bankRate: number;
}

export interface GameState {
  phase: Phase;
  currentBuilder: Colour;
  awaiting: Colour;
  turn: number;
  winner: Colour | null;
  geese: number;
  victims?: Colour[];
  pendingTrade: { from: Colour; to: Colour; give: Resource; take: Resource } | null;
  tiles: Tile[];
  vertices: Vertex[];
  roads: RoadPiece[];
  builders: Builder[];
  ports: Port[];
  longestRoad: Colour | null;
  largestArmy: Colour | null;
  devDeck: number;
  freeRoads: number;
  legal: Legal;
  costs: Costs;
}

export interface Game {
  state: GameState;
  humans: Colour[];
  seed: number;
  board: string;
  difficulty?: Difficulty;
}

export interface GameEvent {
  kind: string;
  colour: Colour;
  other?: Colour;
  number: number;
  resources: Partial<Resources>;
  requested: Partial<Resources>;
  list?: Colour[];
}

export interface ApiError { code: string; message: string }
export interface ApiResult<T = any> {
  ok: boolean;
  status: number;
  data?: T;
  error?: ApiError;
}

export interface Topology { tiles: number[][]; edges: number[][] }
export interface LayoutVertex { id: number; x: number; y: number }
export interface LayoutEdge { id: number; a: number; b: number; x1: number; y1: number; x2: number; y2: number; mx: number; my: number }
export interface LayoutTile { id: number; cx: number; cy: number }
export interface Layout {
  size: number;
  tiles: LayoutTile[];
  vertices: LayoutVertex[];
  edges: LayoutEdge[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}
/** a save as the server expects it back, plus what the browser adds when it stores one */
export interface SaveEntry {
  id?: string;
  savedAt?: string;
  summary?: string;
  save: string;
  humans: Colour[];
  seed: number;
  board: "random" | "classic";
  difficulty?: Difficulty;
}

export type Mode = null | "road" | "basement" | "upgrade";
export interface LogEntry { text: string; colour: Colour | null }

export interface StoreState {
  topology: Topology | null; // fixed board shape from /api/topology
  layout: Layout | null; // screen coordinates computed from it (see geometry.ts)
  game: Game | null;
  log: LogEntry[];
  fresh: { vertices: Set<number>; edges: Set<number> };
  mode: Mode;
  busy: boolean;
  speed: "normal" | "fast";
}

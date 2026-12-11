// A tiny observable store: set(patch) merges and notifies subscribers once.

import type { Colour, DevKind, Resource, StoreState, TileResource } from "./types.js";

export interface Store<T> {
  get: () => T;
  set: (patch: Partial<T>) => void;
  subscribe: (fn: (value: T) => void) => () => boolean;
}

export function createStore<T extends object>(initial: T): Store<T> {
  let value: T = { ...initial };
  const listeners = new Set<(value: T) => void>();
  return {
    get: () => value,
    set(patch) {
      value = { ...value, ...patch };
      listeners.forEach((fn) => fn(value));
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

export const RESOURCES: Resource[] = ["BRICK", "ENERGY", "GLASS", "HEAT", "WIFI"];
// Display names only: the engine keeps its own ids (BRICK, ENERGY, ...), the UI shows a building site.
export const RESOURCE_NAMES: Record<TileResource, string> = { BRICK: "Concrete", ENERGY: "Steel", GLASS: "Glass", HEAT: "Timber", WIFI: "Power", PARK: "Plaza" };
// the four builders are four construction firms; the engine still calls them by colour
export const FACULTY: Record<Colour, string> = { Blue: "Cobalt", Red: "Crimson", Orange: "Amber", Yellow: "Gold" };
export const fac = (colour: Colour): string => FACULTY[colour] ?? colour;
export const RESIDENCE: Record<"B" | "H" | "T", string> = { B: "Cabin", H: "Block", T: "Tower" };
// development cards ("blueprints"): engine id -> display
export const DEV: Record<DevKind, { name: string; text: string }> = {
  KNIGHT: { name: "Inspector", text: "Move the Inspector and take a card. 3 played earns Largest Crew." },
  VICTORY_POINT: { name: "Landmark", text: "Worth 1 point. Stays hidden until it wins." },
  ROAD_BUILDING: { name: "Fast-track", text: "Build 2 roads for free." },
  YEAR_OF_PLENTY: { name: "Stockpile", text: "Take any 2 cards from the bank." },
  MONOPOLY: { name: "Corner", text: "Name a material: everyone hands you all of theirs." },
};
export const DEV_ORDER: DevKind[] = ["KNIGHT", "ROAD_BUILDING", "YEAR_OF_PLENTY", "MONOPOLY", "VICTORY_POINT"];
const LANDMARKS: Record<TileResource, string[]> = {
  BRICK: ["Cement Works", "Brickyard", "Kiln Lane", "Quarry"],
  ENERGY: ["Foundry", "Rebar Row", "Steelyard", "Girder Hall"],
  GLASS: ["Glasshouse", "Atrium", "Skylight", "Curtain Wall"],
  HEAT: ["Sawmill", "Lumber Yard", "Timberline", "Joinery"],
  WIFI: ["Substation", "Grid Hub", "Powerhouse", "Turbine Hall", "Cable Depot"],
  PARK: ["Plaza"],
};
export const landmark = (resource: TileResource, i: number): string => LANDMARKS[resource][i % LANDMARKS[resource].length]!;
export const COLOURS: Colour[] = ["Blue", "Red", "Orange", "Yellow"];

export const store = createStore<StoreState>({
  topology: null, // fixed board shape from /api/topology
  layout: null, // screen coordinates computed from it
  game: null, // { state, humans, seed, board } from the server
  log: [], // [{ text, colour }] newest last
  fresh: { vertices: new Set(), edges: new Set() }, // pieces that just appeared (for pop-in)
  mode: null, // null | "road" | "basement" | "upgrade" while choosing where to build
  busy: false, // a request or bot animation is in flight
  speed: "normal", // bot pacing: "normal" | "fast"
});

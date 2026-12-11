// A tiny observable store: set(patch) merges and notifies subscribers once.

export function createStore(initial) {
  let value = { ...initial };
  const listeners = new Set();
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

export const RESOURCES = ["BRICK", "ENERGY", "GLASS", "HEAT", "WIFI"];
// Display names only: the engine keeps its own ids (BRICK, ENERGY, ...), the UI shows a building site.
export const RESOURCE_NAMES = { BRICK: "Concrete", ENERGY: "Steel", GLASS: "Glass", HEAT: "Timber", WIFI: "Power", PARK: "Plaza" };
// the four builders are four construction firms; the engine still calls them by colour
export const FACULTY = { Blue: "Cobalt", Red: "Crimson", Orange: "Amber", Yellow: "Gold" };
export const fac = (colour) => FACULTY[colour] ?? colour;
export const RESIDENCE = { B: "Cabin", H: "Block", T: "Tower" };
// development cards ("blueprints"): engine id -> display
export const DEV = {
  KNIGHT: { name: "Inspector", text: "Move the Inspector and take a card. 3 played earns Largest Crew." },
  VICTORY_POINT: { name: "Landmark", text: "Worth 1 point. Stays hidden until it wins." },
  ROAD_BUILDING: { name: "Fast-track", text: "Build 2 roads for free." },
  YEAR_OF_PLENTY: { name: "Stockpile", text: "Take any 2 cards from the bank." },
  MONOPOLY: { name: "Corner", text: "Name a material: everyone hands you all of theirs." },
};
export const DEV_ORDER = ["KNIGHT", "ROAD_BUILDING", "YEAR_OF_PLENTY", "MONOPOLY", "VICTORY_POINT"];
const LANDMARKS = {
  BRICK: ["Cement Works", "Brickyard", "Kiln Lane", "Quarry"],
  ENERGY: ["Foundry", "Rebar Row", "Steelyard", "Girder Hall"],
  GLASS: ["Glasshouse", "Atrium", "Skylight", "Curtain Wall"],
  HEAT: ["Sawmill", "Lumber Yard", "Timberline", "Joinery"],
  WIFI: ["Substation", "Grid Hub", "Powerhouse", "Turbine Hall", "Cable Depot"],
  PARK: ["Plaza"],
};
export const landmark = (resource, i) => LANDMARKS[resource][i % LANDMARKS[resource].length];
export const COLOURS = ["Blue", "Red", "Orange", "Yellow"];

export const store = createStore({
  topology: null, // fixed board shape from /api/topology
  layout: null, // screen coordinates computed from it
  game: null, // { state, humans, seed, board } from the server
  log: [], // [{ text, colour }] newest last
  rolls: Array(13).fill(0), // how often each dice total came up this session (index = total)
  fresh: { vertices: new Set(), edges: new Set() }, // pieces that just appeared (for pop-in)
  mode: null, // null | "road" | "basement" | "upgrade" while choosing where to build
  busy: false, // a request or bot animation is in flight
  speed: "normal", // bot pacing: "normal" | "fast"
});

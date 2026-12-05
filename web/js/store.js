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
export const RESOURCE_NAMES = { BRICK: "Brick", ENERGY: "Energy", GLASS: "Glass", HEAT: "Heat", WIFI: "WiFi", PARK: "Park" };
export const COLOURS = ["Blue", "Red", "Orange", "Yellow"];

export const store = createStore({
  topology: null, // fixed board shape from /api/topology
  layout: null, // screen coordinates computed from it
  game: null, // { state, humans, seed, board } from the server
  log: [], // [{ text, colour }] newest last
  fresh: { vertices: new Set(), edges: new Set() }, // pieces that just appeared (for pop-in)
  mode: null, // null | "road" | "basement" | "upgrade" while choosing where to build
  busy: false, // a request or bot animation is in flight
  speed: "normal", // bot pacing: "normal" | "fast"
});

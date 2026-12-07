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
// Display names only: the engine keeps its own ids (BRICK, ENERGY, ...), the UI shows campus life.
export const RESOURCE_NAMES = { BRICK: "Textbooks", ENERGY: "Coffee", GLASS: "Co-op $", HEAT: "Pizza", WIFI: "Wifi", PARK: "Laurel Creek" };
// the four builders are four faculties; the engine still calls them by colour
export const FACULTY = { Blue: "Math", Red: "Science", Orange: "Engineering", Yellow: "Arts" };
export const fac = (colour) => FACULTY[colour] ?? colour;
export const RESIDENCE = { B: "Dorm", H: "Suite", T: "Tower" };
const LANDMARKS = {
  BRICK: ["Dana Porter", "Bookstore", "Hagey Hall", "Needles"],
  ENERGY: ["Tim's", "Mudie's", "Bubble Tea", "SLC Café"],
  GLASS: ["Tatham", "Co-op Office", "Velocity", "Career Hub"],
  HEAT: ["The Plaza", "Food Court", "Pizza Night", "Late Night"],
  WIFI: ["Davis Centre", "E7", "QNC", "E5", "CPH"],
  PARK: ["Laurel Creek"],
};
export const landmark = (resource, i) => LANDMARKS[resource][i % LANDMARKS[resource].length];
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

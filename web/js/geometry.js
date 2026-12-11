// Pure geometry: turns the engine's board topology into screen coordinates.
// The engine only knows which vertices belong to which tile; each tile is a
// flat-topped hexagon whose corners are listed topL, topR, midL, midR, botL, botR.
// Tile 0 is placed at the origin, then neighbours are found by the pair of corners
// two tiles share. No DOM here, so it can be tested with node.
const SQ3 = Math.sqrt(3);
// corner offsets for a hexagon of radius 1 (y grows downward)
export const CORNERS = [
    [-0.5, -SQ3 / 2], // topL
    [0.5, -SQ3 / 2], // topR
    [-1, 0], // midL
    [1, 0], // midR
    [-0.5, SQ3 / 2], // botL
    [0.5, SQ3 / 2], // botR
];
// where the neighbour sits, keyed by the pair of corner indices (in the tile we are leaving) it shares
const NEIGHBOUR = {
    "0,1": [0, -SQ3],
    "1,3": [1.5, -SQ3 / 2],
    "3,5": [1.5, SQ3 / 2],
    "4,5": [0, SQ3],
    "2,4": [-1.5, SQ3 / 2],
    "0,2": [-1.5, -SQ3 / 2],
};
/**
 * @param topology the board shape from the engine
 * @param size hexagon radius in SVG units
 */
export function computeLayout(topology, size = 60) {
    const { tiles, edges } = topology;
    const centers = new Array(tiles.length).fill(null);
    centers[0] = [0, 0];
    const queue = [0];
    while (queue.length) {
        const a = queue.shift();
        for (let b = 0; b < tiles.length; b++) {
            if (centers[b])
                continue;
            const shared = [];
            tiles[a].forEach((v, i) => {
                if (tiles[b].includes(v))
                    shared.push(i);
            });
            if (shared.length !== 2)
                continue;
            const offset = NEIGHBOUR[shared.join(",")];
            if (!offset)
                throw new Error(`unexpected shared corners ${shared} between tiles ${a} and ${b}`);
            const from = centers[a];
            centers[b] = [from[0] + offset[0] * size, from[1] + offset[1] * size];
            queue.push(b);
        }
    }
    if (centers.some((c) => !c))
        throw new Error("topology is not connected");
    const placed = centers;
    const vertexPos = new Map();
    tiles.forEach((corners, t) => {
        corners.forEach((v, i) => {
            const x = placed[t][0] + CORNERS[i][0] * size;
            const y = placed[t][1] + CORNERS[i][1] * size;
            const seen = vertexPos.get(v);
            if (seen && Math.hypot(seen.x - x, seen.y - y) > size * 0.01) {
                throw new Error(`vertex ${v} is placed inconsistently by tile ${t}`);
            }
            if (!seen)
                vertexPos.set(v, { id: v, x, y });
        });
    });
    const vertices = [...vertexPos.values()].sort((p, q) => p.id - q.id);
    const edgeList = edges.map(([a, b], id) => {
        const p = vertexPos.get(a);
        const q = vertexPos.get(b);
        return { id, a: a, b: b, x1: p.x, y1: p.y, x2: q.x, y2: q.y, mx: (p.x + q.x) / 2, my: (p.y + q.y) / 2 };
    });
    const tileList = placed.map(([cx, cy], id) => ({ id, cx, cy }));
    const xs = vertices.map((v) => v.x);
    const ys = vertices.map((v) => v.y);
    const bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
    return { size, tiles: tileList, vertices, edges: edgeList, bounds };
}
/** polygon points string for a tile's hexagon, optionally shrunk (scale < 1) */
export function hexPoints(cx, cy, size, scale = 1) {
    return CORNERS.map((c) => c) // order for drawing a closed outline: topL, topR, midR, botR, botL, midL
        .map((_, i) => [0, 1, 3, 5, 4, 2][i])
        .map((ci) => `${(cx + CORNERS[ci][0] * size * scale).toFixed(2)},${(cy + CORNERS[ci][1] * size * scale).toFixed(2)}`)
        .join(" ");
}

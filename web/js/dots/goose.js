// An original goose, built from ellipsoids, tubes and lofted surfaces, drawn as a gold dot cloud.
// Faces +x, y is up. Body is fixed; neck, head and a wing glint move in live().
import { TAU, seeded } from "./brush.js";

const bez = (a, b, c, d, t) => {
  const u = 1 - t;
  return [0, 1, 2].map(
    (i) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i],
  );
};

// neck from the shoulders to the head; `lean` and `turn` are the idle sway
function neck(lean, turn) {
  const base = [0.55, 0.28, 0];
  const c1 = [1.0 + lean * 0.4, 0.6, 0];
  const c2 = [0.4 + lean * 0.5, 1.3, turn * 0.1];
  const head = [0.85 + lean, 1.62, turn * 0.16];
  return { base, c1, c2, head };
}

export const goose = {
  name: "goose",
  motion: "breathe",
  view: "front",
  loop: 9,
  budget: 26000,
  palette: "gold",
  style: "round",
  fx: ["bloom", "grain", "vignette"],
  still: 0.1,

  draw(pen) {
    // pose the whole bird three-quarters to the camera
    // a pond of concentric rings under the bird
    for (const [r, t] of [[1.0, 0.8], [1.45, 0.55], [1.95, 0.35], [2.5, 0.2]]) pen.ring([0, -1.02, 0], [r, 0, 0], [0, 0, r * 0.72], { tone: t, hue: 0.25 });
    pen.at({ turn: [0, -0.62, 0] }, () => {
      // body: a deep chest tapering to the tail
      pen.ellipsoid([0, 0, 0], [0.82, 0.46, 0.42], { tone: 0.78 });
      pen.ellipsoid([0.42, 0.1, 0], [0.42, 0.42, 0.38], { tone: 0.82 });
      // tail: a short fan lifted off the rump
      pen.surface(
        (u, v) => {
          const a = (u - 0.5) * 0.9;
          const r = 0.12 + v * 0.62;
          return [-0.72 - Math.cos(a) * r, 0.14 + v * 0.16, Math.sin(a) * r * 0.7];
        },
        8,
        10,
        { tone: 0.7, hue: 0.2 },
      );
      // folded wings: a long leaf lying on each flank, tip crossing over the tail
      for (const s of [-1, 1]) {
        pen.surface(
          (u, v) => {
            const x = 0.45 - u * 1.3;
            const half = Math.sin(Math.min(1, u * 1.05) * Math.PI * 0.92) * 0.26 * (0.4 + v * 0.6);
            const z = s * (0.34 - v * 0.02 + u * 0.06) + s * half * 0.0;
            const y = 0.28 - u * 0.06 + (v - 0.5) * half * 1.6 - u * u * 0.04;
            return [x, y, z];
          },
          22,
          9,
          { tone: 0.9, hue: 0.55 },
        );
        // primary feather lines for definition
        for (let f = 0; f < 6; f++) {
          const v = f / 5;
          pen.line(
            [0.05 - v * 0.08, 0.34 - v * 0.2, s * (0.36 + v * 0.01)],
            [-0.75 - v * 0.05, 0.22 - v * 0.2, s * (0.37 + v * 0.02)],
            { tone: 1, hue: 0.8, gap: 0.03 },
          );
        }
      }
      // legs and webbed feet
      for (const s of [-1, 1]) {
        const hip = [0.08, -0.4, s * 0.17];
        const foot = [0.12, -0.98, s * 0.2];
        pen.tube(hip, foot, 0.045, 0.032, { tone: 0.7, hue: 0.3 });
        // three toes joined by a web
        const toes = [
          [0.5, -1.0, s * 0.38],
          [0.58, -1.0, s * 0.2],
          [0.5, -1.0, s * 0.02],
        ];
        for (const t of toes) pen.tube(foot, t, 0.028, 0.02, { tone: 0.85, hue: 0.4 });
        pen.facet(foot, toes[0], toes[1], { tone: 0.5, hue: 0.3 });
        pen.facet(foot, toes[1], toes[2], { tone: 0.5, hue: 0.3 });
      }
    });
  },

  live(pen, p) {
    const w = (k, o = 0) => Math.sin(p * TAU * k + o);
    const lean = w(1) * 0.07;
    const turn = w(1, 1.2);
    const n = neck(lean, turn);
    pen.at({ turn: [0, -0.62, 0] }, () => {
      // neck as a stack of tapered tube segments along the curve
      const steps = 14;
      let prev = bez(n.base, n.c1, n.c2, n.head, 0);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const next = bez(n.base, n.c1, n.c2, n.head, t);
        const r0 = 0.17 - 0.09 * ((i - 1) / steps);
        const r1 = 0.17 - 0.09 * t;
        pen.tube(prev, next, r0, r1, { tone: 0.88, hue: 0.1 + t * 0.4 });
        prev = next;
      }
      // black collar band reads as the goose "stocking" via a bright ring
      const [hx, hy, hz] = n.head;
      pen.ellipsoid([hx + 0.06, hy + 0.02, hz], [0.17, 0.12, 0.11], { tone: 0.95, hue: 0.5 });
      // bill: a wedge pointing forward and slightly down
      const bill = (u, v) => {
        const a = (v - 0.5) * TAU;
        const taper = (1 - u * 0.75) * 0.075;
        return [hx + 0.18 + u * 0.3, hy - 0.02 - u * 0.04 + Math.sin(a) * taper * 0.8, hz + Math.cos(a) * taper];
      };
      pen.surface(bill, 8, 12, { tone: 1, hue: 0.9 });
      // eye
      pen.sparkle([hx + 0.12, hy + 0.07, hz + 0.1], 0.04, { tone: 1, hue: 1 });
      pen.sparkle([hx + 0.12, hy + 0.07, hz - 0.1], 0.04, { tone: 1, hue: 1 });
      // a slow glint travelling along the folded wing
      const g = (p * 2) % 1;
      for (const s of [-1, 1]) {
        pen.sparkle([0.4 - g * 1.2, 0.3 - g * 0.1, s * 0.4], 0.07 * Math.sin(g * Math.PI), { tone: 1, hue: 0.95 });
      }
    });
    // drifting motes so the goose sits in air, not a void
    const random = seeded(11);
    for (let i = 0; i < 90; i++) {
      const a = random() * TAU;
      const r = 1.2 + random() * 0.8;
      const t = (random() + p) % 1;
      pen.dot([Math.cos(a) * r, -1 + t * 2.4, Math.sin(a) * r * 0.6], {
        tone: Math.sin(t * Math.PI) * 0.7,
        hue: 0.3,
        size: 0.01 + random() * 0.012,
      });
    }
  },
};


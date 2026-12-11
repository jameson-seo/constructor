// Decoration behind the game board: building-site shapes drift across the empty
// space, slide in from one side and out the other, with a few big ones turning
// slowly in the corners. Pure decoration; it never touches the game.
const INK = "#17120b";
const SHAPES = {
    hardhat: (c) => `<path d="M8 38a22 22 0 0 1 44 0z" fill="${c}"/><rect x="4" y="38" width="52" height="8" rx="3" fill="${c}"/><rect x="26" y="14" width="8" height="14" fill="#fffaf0" opacity=".6"/>`,
    cone: (c) => `<path d="M30 6 46 50H14z" fill="${c}"/><rect x="8" y="50" width="44" height="7" rx="2" fill="${c}"/><path d="M23 30h14M19 41h22" stroke="#fffaf0" stroke-width="5" fill="none"/>`,
    girder: (c) => `<rect x="4" y="12" width="52" height="10" fill="${c}"/><rect x="4" y="38" width="52" height="10" fill="${c}"/><rect x="24" y="22" width="12" height="16" fill="${c}"/>`,
    bricks: (c) => `<rect x="4" y="38" width="24" height="14" fill="${c}"/><rect x="30" y="38" width="24" height="14" fill="${c}"/><rect x="17" y="22" width="24" height="14" fill="${c}"/><rect x="4" y="6" width="24" height="14" fill="${c}"/>`,
    gear: (c) => `<circle cx="30" cy="30" r="17" fill="${c}"/><g fill="${c}"><rect x="25" y="3" width="10" height="12"/><rect x="25" y="45" width="10" height="12"/><rect x="3" y="25" width="12" height="10"/><rect x="45" y="25" width="12" height="10"/></g><circle cx="30" cy="30" r="6" fill="#fffaf0"/>`,
    bolt: (c) => `<path d="M34 3 12 33h14l-4 24 26-33H34z" fill="${c}"/>`,
    crane: (c) => `<path d="M16 56V12M16 12H54M16 20l16-8M42 12v14" fill="none" stroke-width="5" stroke-linecap="round"/><path d="M16 56 28 56 16 40z" fill="${c}"/><rect x="38" y="26" width="10" height="8" fill="${c}"/>`,
    triangle: (c) => `<path d="M30 6 54 52H6z" fill="${c}"/>`,
    circle: (c) => `<circle cx="30" cy="30" r="22" fill="${c}"/>`,
    plus: (c) => `<path d="M22 6h16v16h16v16H38v16H22V38H6V22h16z" fill="${c}"/>`,
    zigzag: () => `<path d="M4 40 16 18 28 40 40 18 56 40" fill="none" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`,
    ring: (c) => `<circle cx="30" cy="30" r="20" fill="none" stroke="${c}" stroke-width="10"/>`,
};
const COLOURS = ["#ffd23f", "#ff6b9d", "#18c9a8", "#ff9d4d", "#bfe0ff", "#cdbbff", "#f06d4a"];
const NAMES = Object.keys(SHAPES);
function shape(name, colour) {
    const wrap = document.createElement("div");
    wrap.className = "bg-shape";
    wrap.innerHTML = `<svg viewBox="0 0 60 60" aria-hidden="true" stroke="${INK}" stroke-width="3" stroke-linejoin="round">${SHAPES[name](colour)}</svg>`;
    return wrap;
}
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[(Math.random() * list.length) | 0];
export function initGameBackground(layer) {
    if (!layer || layer.childElementCount)
        return;
    // travellers: cross the whole screen, slowly, from either side
    for (let i = 0; i < 18; i++) {
        const el = shape(pick(NAMES), COLOURS[i % COLOURS.length]);
        const dir = i % 2 ? 1 : -1;
        const size = rand(44, 96);
        el.classList.add("travel");
        el.style.cssText = `--s:${size}px;--y:${rand(4, 90)}%;--x0:${dir > 0 ? -15 : 105}vw;--x1:${dir > 0 ? 105 : -15}vw;--spin:${rand(-50, 50)}deg;--bob:${rand(10, 40)}px;` +
            `animation-duration:${rand(26, 52)}s,${rand(3, 6)}s;animation-delay:${-rand(0, 40)}s,${-rand(0, 5)}s;`;
        layer.append(el);
    }
    // big slow ones in the corners and edges
    const corners = [["8%", "12%"], ["90%", "10%"], ["6%", "88%"], ["92%", "86%"], ["50%", "96%"], ["48%", "2%"]];
    corners.forEach(([x, y], i) => {
        const el = shape(pick(["gear", "ring", "plus", "triangle", "circle", "gear"]), COLOURS[(i * 2 + 1) % COLOURS.length]);
        el.classList.add("anchor");
        el.style.cssText = `--s:${rand(90, 150)}px;--x:${x};--y:${y};animation-duration:${rand(24, 46)}s;animation-direction:${i % 2 ? "reverse" : "normal"};`;
        layer.append(el);
    });
}

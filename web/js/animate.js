// Small visual effects: dice and floating "+1 Brick" text. Everything here is
// cosmetic and respects prefers-reduced-motion.
// pip positions on a 3x3 grid, for faces 1-6
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function setFace(die, n) {
    die.replaceChildren(...Array.from({ length: 9 }, (_, i) => {
        const p = document.createElement("i");
        if (PIPS[n].includes(i))
            p.className = "pip";
        return p;
    }));
}
const rollFace = () => 1 + Math.floor(Math.random() * 6);
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// the server only reports the sum, so show any pair of dice that adds up to it
function splitSum(sum) {
    const lo = Math.max(1, sum - 6);
    const hi = Math.min(6, sum - 1);
    const d1 = lo + Math.floor(Math.random() * (hi - lo + 1));
    return [d1, sum - d1];
}
export async function showDice(container, sum, who) {
    container.hidden = false;
    container.replaceChildren();
    const label = document.createElement("div");
    label.className = "dice-label";
    label.textContent = `${who} rolled`;
    container.classList.remove("landed");
    const a = document.createElement("span");
    const b = document.createElement("span");
    a.className = b.className = "die";
    const totalEl = document.createElement("span");
    totalEl.className = "dice-total";
    container.append(label, a, b, totalEl);
    setFace(a, 1);
    setFace(b, 1);
    if (!reduced()) {
        container.classList.add("rolling");
        const spin = setInterval(() => {
            setFace(a, rollFace());
            setFace(b, rollFace());
        }, 70);
        await sleep(900);
        clearInterval(spin);
        container.classList.remove("rolling");
    }
    const [d1, d2] = splitSum(sum);
    setFace(a, d1);
    setFace(b, d2);
    container.classList.add("landed");
    setTimeout(() => container.classList.remove("landed"), 900);
    totalEl.textContent = String(sum);
    container.setAttribute("aria-label", `${who} rolled ${sum}`);
}
/** floating text above an element, e.g. float(card, "+2") */
export function floatText(target, text) {
    if (!target || reduced())
        return;
    const span = document.createElement("span");
    span.className = "float";
    span.textContent = text;
    target.append(span);
    setTimeout(() => span.remove(), 1400);
}
export { sleep };

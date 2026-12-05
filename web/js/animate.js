// Small visual effects: dice and floating "+1 Brick" text. Everything here is
// cosmetic and respects prefers-reduced-motion.

const FACES = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"]; // die faces 1-6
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
  const a = document.createElement("span");
  const b = document.createElement("span");
  a.className = b.className = "die";
  const totalEl = document.createElement("span");
  totalEl.className = "dice-total";
  container.append(label, a, b, totalEl);

  if (!reduced()) {
    container.classList.add("rolling");
    const spin = setInterval(() => {
      a.textContent = FACES[Math.floor(Math.random() * 6)];
      b.textContent = FACES[Math.floor(Math.random() * 6)];
    }, 70);
    await sleep(650);
    clearInterval(spin);
    container.classList.remove("rolling");
  }
  const [d1, d2] = splitSum(sum);
  a.textContent = FACES[d1 - 1];
  b.textContent = FACES[d2 - 1];
  totalEl.textContent = String(sum);
  container.setAttribute("aria-label", `${who} rolled ${sum}`);
}

/** floating text above an element, e.g. float(card, "+2") */
export function floatText(target, text) {
  if (!target || reduced()) return;
  const span = document.createElement("span");
  span.className = "float";
  span.textContent = text;
  target.append(span);
  setTimeout(() => span.remove(), 1400);
}

export { sleep };

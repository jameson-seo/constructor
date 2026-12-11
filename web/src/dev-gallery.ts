// The scenario gallery (web/dev.html): every prepared screen at several window sizes, each loaded
// in its own iframe (index.html?dev=<id>), with the layout checks from dev.ts run inside it.

import { scenarios } from "./dev.js";
import type { Problem } from "./dev.js";

interface Size { key: string; label: string; w: number; h: number; scale: number }
const SIZES: Size[] = [
  { key: "desktop", label: "Desktop 1440x800", w: 1440, h: 800, scale: 0.4 },
  { key: "laptop", label: "Laptop 1366x650", w: 1366, h: 650, scale: 0.4 },
  { key: "tablet", label: "Tablet 1024x768", w: 1024, h: 768, scale: 0.4 },
  { key: "small", label: "Small 800x600", w: 800, h: 600, scale: 0.45 },
  { key: "phone", label: "Phone 390x800", w: 390, h: 800, scale: 0.45 },
];
interface Cell { id: string; size: Size; frame: HTMLIFrameElement; status: HTMLElement; problems: HTMLUListElement; result?: Problem[]; section: HTMLElement }

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const cells: Cell[] = [];
const enabled = new Set<string>(SIZES.map((s) => s.key));
(window as unknown as { __devResults: unknown }).__devResults = [];

function build(): void {
  const list = $("list");
  list.replaceChildren();
  cells.length = 0;
  for (const sc of scenarios) {
    const section = document.createElement("section");
    section.dataset.id = sc.id;
    const h = document.createElement("h2");
    h.textContent = sc.title;
    const id = document.createElement("small");
    id.textContent = sc.id;
    h.append(id);
    const frames = document.createElement("div");
    frames.className = "frames";
    section.append(h, frames);
    for (const size of SIZES.filter((s) => enabled.has(s.key))) {
      const wrap = document.createElement("div");
      wrap.className = "frame";
      const label = document.createElement("small");
      const status = document.createElement("span");
      status.className = "badge wait";
      status.textContent = "waiting";
      label.append(size.label + " ", status);
      const shot = document.createElement("div");
      shot.className = "shot";
      shot.style.width = `${size.w * size.scale}px`;
      shot.style.height = `${size.h * size.scale}px`;
      const frame = document.createElement("iframe");
      frame.width = String(size.w);
      frame.height = String(size.h);
      frame.style.transform = `scale(${size.scale})`;
      frame.title = `${sc.title} at ${size.label}`;
      const open = document.createElement("a");
      open.href = `/index.html?dev=${sc.id}`;
      open.target = "_blank";
      open.title = "Open full size";
      shot.append(frame, open);
      const problems = document.createElement("ul");
      problems.className = "problems";
      wrap.append(label, shot, problems);
      frames.append(wrap);
      cells.push({ id: sc.id, size, frame, status, problems, section });
    }
    list.append(section);
  }
}

function paint(): void {
  const done = cells.filter((c) => c.result);
  const bad = done.filter((c) => c.result!.length);
  for (const c of cells) {
    if (!c.result) continue;
    c.status.className = `badge ${c.result.length ? "bad" : "ok"}`;
    c.status.textContent = c.result.length ? `${c.result.length} problem${c.result.length === 1 ? "" : "s"}` : "ok";
    c.problems.replaceChildren(...c.result.map((p) => { const li = document.createElement("li"); li.textContent = `${p.check}: ${p.detail}`; return li; }));
  }
  const summary = $("summary");
  summary.textContent = done.length < cells.length ? `Checked ${done.length} of ${cells.length}…` : bad.length ? `${bad.length} of ${cells.length} screens have problems` : `All ${cells.length} screens pass`;
  summary.className = done.length < cells.length ? "" : bad.length ? "bad" : "good";
  const onlyBad = $<HTMLInputElement>("only-bad").checked;
  for (const section of document.querySelectorAll<HTMLElement>("main > section")) {
    const mine = cells.filter((c) => c.section === section);
    section.hidden = onlyBad && !mine.some((c) => c.result?.length);
  }
  (window as unknown as { __devResults: unknown }).__devResults = cells.map((c) => ({ id: c.id, size: c.size.key, done: Boolean(c.result), problems: c.result ?? [] }));
}

window.addEventListener("message", (e) => {
  const d = e.data as { type?: string; id?: string; problems?: Problem[] } | null;
  if (d?.type !== "dev-result") return;
  const cell = cells.find((c) => c.frame.contentWindow === e.source);
  if (cell) { cell.result = d.problems ?? []; paint(); next(); }
});

// a few at a time, so 100+ iframes do not all boot at once
let queue: Cell[] = [];
let running = 0;
function next(): void {
  running = Math.max(0, cells.filter((c) => c.frame.src && !c.result && Date.now() - Number(c.frame.dataset.t) < 9000).length);
  while (running < 4 && queue.length) {
    const c = queue.shift()!;
    c.frame.dataset.t = String(Date.now());
    c.frame.src = `/index.html?dev=${c.id}`;
    running++;
    setTimeout(() => { if (!c.result) { c.result = [{ check: "load", detail: "did not finish loading in 9 s" }]; paint(); next(); } }, 9000);
  }
}
function runAll(): void {
  build();
  queue = [...cells];
  paint();
  next();
}

const sizes = $("sizes");
for (const s of SIZES) {
  const l = document.createElement("label");
  const cb = document.createElement("input");
  cb.type = "checkbox";
  cb.checked = true;
  cb.addEventListener("change", () => { cb.checked ? enabled.add(s.key) : enabled.delete(s.key); runAll(); });
  l.append(cb, s.key);
  sizes.append(l);
}
$("run").addEventListener("click", runAll);
$("only-bad").addEventListener("change", paint);
runAll();

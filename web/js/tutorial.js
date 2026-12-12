// The illustrated "How to play": a short slideshow. Each step is a still picture (drawn by tools/make-tour.mjs
// into web/img/tour/) with a few plain sentences beside it. Text only comes from this file.
const SLIDES = [
    {
        title: "The goal: reach 10 points",
        img: "1-goal",
        points: [
            "You run a construction firm. Three computer firms race you to build up the plot.",
            "A Cabin is worth 1 point, a Block 2 and a Tower 3. Bonuses and hidden cards add more.",
            "The first firm to 10 points wins.",
        ],
    },
    {
        title: "Your turn at a glance",
        img: "2-turn",
        points: [
            "Roll the dice. Then build, trade or buy blueprints as much as you can afford. Then end your turn.",
            "The banner at the top always says what to do next. Menu (top left) saves the game and changes bot speed.",
            "Keyboard: R rolls, 1 to 6 pick the build buttons, E ends your turn. The Rules list every key.",
        ],
    },
    {
        title: "Setup: place your first two cabins",
        img: "3-setup",
        points: [
            "Each firm places 2 cabins, with a road beside each, taking turns. Click a glowing dot, then a line next to it.",
            "A cabin touches the tiles around its corner. When one of those numbers is rolled, you get that material.",
            "Your second cabin pays out at once: 1 card from each tile it touches. Cabins must be two corners apart.",
        ],
    },
    {
        title: "Roll the dice, collect materials",
        img: "4-roll",
        points: [
            "Every tile showing the rolled number pays out to the firms next to it: 1 card for a Cabin, 2 for a Block, 3 for a Tower.",
            "Numbers with more dots (6 and 8, in red) come up most often.",
            "Your cards appear in the Hand panel on the left.",
        ],
    },
    {
        title: "Spend cards to build",
        img: "5-build",
        points: [
            "Use the buttons at the bottom: Road, Cabin, Upgrade. A button is dimmed if you cannot afford it or have no legal spot.",
            "Click a button, then click a glowing spot on the board. Roads must connect to your own roads or buildings. Esc cancels.",
            "The Costs panel on the right always shows the prices.",
        ],
    },
    {
        title: "Rolling a 7: the Inspector",
        img: "6-seven",
        points: [
            "A 7 pays nobody. Anyone holding 10 or more cards drops half of them.",
            "The roller moves the Inspector onto any tile. That tile stops paying until the Inspector moves again.",
            "You also steal one random card from a firm with a building next to that tile.",
        ],
    },
    {
        title: "Trading",
        img: "7-trade",
        points: [
            "Trade: pick a firm, then tap the card you want and the card you will give. They may say no.",
            "Bank: 4 of one card for 1 of any other. Build a cabin by a harbour to improve that rate.",
            "A 3:1 harbour works for any card. A 2:1 harbour with a material icon works for that one material.",
        ],
    },
    {
        title: "Blueprints",
        img: "8-blueprints",
        points: [
            "Click Blueprint to buy a mystery card. You can play one per turn, but not on the turn you bought it.",
            "Inspector: move it and steal. Fast-track: 2 free roads. Stockpile: take any 2 cards. Corner: name a material and every firm hands you theirs.",
            "Landmark cards are worth 1 hidden point each. Nobody sees them until someone wins.",
        ],
    },
    {
        title: "Bonus points",
        img: "9-bonus",
        points: [
            "Longest Road: 5 or more connected roads in a row earns +2. A rival's building on your road cuts it.",
            "Largest Crew: play 3 or more Inspector cards, more than anyone else, to earn +2.",
            "If another firm beats your record, they take the bonus. Watch the badges in the Firms panel.",
        ],
    },
];
export function initTutorial() {
    const dialog = document.getElementById("help-dialog");
    const art = document.getElementById("tut-art");
    const title = document.getElementById("tut-title");
    const list = document.getElementById("tut-points");
    const dots = document.getElementById("tut-dots");
    const back = document.getElementById("tut-back");
    const next = document.getElementById("tut-next");
    const count = document.getElementById("tut-count");
    let i = 0;
    const show = (n) => {
        const target = Math.max(0, Math.min(SLIDES.length - 1, n));
        const dir = target >= i ? 1 : -1;
        i = target;
        const s = SLIDES[i];
        const img = Object.assign(new Image(), { src: `img/tour/${s.img}.svg`, alt: "", width: 640, height: 400, decoding: "async" });
        img.style.setProperty("--dir", dir);
        art.replaceChildren(img);
        [title, list].forEach((n2) => { n2.classList.remove("tour-in"); void n2.offsetWidth; n2.classList.add("tour-in"); });
        title.textContent = s.title;
        list.replaceChildren(...s.points.map((t) => Object.assign(document.createElement("li"), { textContent: t })));
        dots.querySelectorAll("button").forEach((d, k) => d.setAttribute("aria-current", k === i ? "true" : "false"));
        count.textContent = `${i + 1} of ${SLIDES.length}`;
        back.disabled = i === 0;
        next.textContent = i === SLIDES.length - 1 ? "Got it" : "Next";
        // warm the next picture so the change is instant
        if (SLIDES[i + 1])
            new Image().src = `img/tour/${SLIDES[i + 1].img}.svg`;
    };
    dots.replaceChildren(...SLIDES.map((s, k) => {
        const b = document.createElement("button");
        b.type = "button";
        b.setAttribute("aria-label", `Step ${k + 1}: ${s.title}`);
        b.addEventListener("click", () => show(k));
        return b;
    }));
    back.addEventListener("click", () => show(i - 1));
    next.addEventListener("click", () => (i === SLIDES.length - 1 ? dialog.close() : show(i + 1)));
    dialog.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight")
            show(i + 1);
        if (e.key === "ArrowLeft")
            show(i - 1);
    });
    return () => { show(0); if (!dialog.open)
        dialog.showModal(); };
}

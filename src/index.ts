import * as a1lib from "alt1";
import "./index.html";
import "./appconfig.json";
import "./icon.png";
import { SpecChat, SpecTag, matchSpecLine } from "./chat";

// ----- Config -----

const TICK_MS = 300;          // how often we check the screen
const FULL_SCAN_MS = 600;     // min gap between full-screen searches
const BOSS_GONE_MS = 10_000;  // phase box gone this long = fight over, reset the spec cycle
const POS_PAD = 4;            // px of slack around the last known position

// ----- UI -----

const statusEl = document.getElementById("status") as HTMLDivElement;

function setStatus(text: string, cls: "" | "watching") {
    statusEl.textContent = text;
    statusEl.className = cls;
}

// ----- Detection -----
// "prefix" is the "Phase:" text, used to locate the box anywhere on screen.
// phaseN are the full "Phase: N" crops (same framing), used to read the number.

const PHASES = [1, 2, 3, 4, 5];
const HOLD_MS = 1500;  // keep showing the last phase briefly if the box is momentarily obscured

interface Needles { prefix: ImageData; phases: { phase: number, img: ImageData }[]; }
let needles: Needles | null = null;

// Keep each promise in a variable: `require(...).then(...)` gets compiled by webpack
// into an unbound `.then` call, which throws on load.
const prefixP: Promise<ImageData> = require("./assets/prefix.data.png");
const phaseP: Promise<ImageData>[] = [
    require("./assets/phase1.data.png"),
    require("./assets/phase2.data.png"),
    require("./assets/phase3.data.png"),
    require("./assets/phase4.data.png"),
    require("./assets/phase5.data.png"),
];
Promise.all([prefixP, ...phaseP]).then(([prefix, ...imgs]) => {
    needles = { prefix, phases: imgs.map((img, i) => ({ phase: PHASES[i], img })) };
});  // a load failure surfaces via the page's unhandledrejection handler

let lastPos: { x: number, y: number } | null = null;
let lastFullScan = 0;
let lastSeen = 0;          // last time the box was visible
let shownPhase: number | null = null;  // 0 = box visible but number not recognised

/** Reads the phase number from a capture whose top-left is at the box's text origin (± POS_PAD). */
function readPhase(img: a1lib.ImgRef, n: Needles): number {
    for (const { phase, img: needle } of n.phases) {
        if (img.findSubimage(needle).length) return phase;
    }
    return 0;
}

/** Checks around the last known position. Returns the phase (0 = unknown), or null if the box isn't there. */
function checkAtLastPos(n: Needles): number | null {
    if (!lastPos) return null;
    const x = Math.max(0, lastPos.x - POS_PAD);
    const y = Math.max(0, lastPos.y - POS_PAD);
    const sample = n.phases[0].img;
    try {
        const img = a1lib.captureHold(x, y, sample.width + POS_PAD * 2, sample.height + POS_PAD * 2);
        const hits = img.findSubimage(n.prefix);
        if (!hits.length) return null;
        lastPos = { x: x + hits[0].x, y: y + hits[0].y };
        return readPhase(img, n);
    } catch { /* region off-screen (e.g. client resized) */ }
    return null;
}

function scanFullScreen(n: Needles): boolean {
    const hits = a1lib.captureHoldFullRs().findSubimage(n.prefix);
    if (hits.length) { lastPos = hits[0]; return true; }
    return false;
}

// ----- Special attack cycle (phases 4 & 5) -----
// P4 always starts at spec 1. Entering P5 keeps the position: if P4's last spec
// was #2, P5's first is #3.

interface Spec { name: string; tags: SpecTag[]; }
const spec = (name: string, ...tags: SpecTag[]): Spec => ({ name, tags });

// `tags` = the chat lines each spec produces (tiles has none; it comes with bleed).
const CYCLES: Record<4 | 5, Spec[]> = {
    4: [
        spec("Bleed + tiles", "bleed"),
        spec("Crosscut", "crosscut"),
        spec("Lunge + waves", "lunge", "waves"),
        spec("Bleed + meatball", "bleed", "meatball"),
        spec("Crosscut", "crosscut"),
        spec("Lunge + waves", "lunge", "waves"),
    ],
    5: [
        spec("Bleed + tiles", "bleed"),
        spec("Crosscut", "crosscut"),
        spec("Lunge + meatball", "lunge", "meatball"),
        spec("Bleed + tiles", "bleed"),
        spec("Crosscut", "crosscut"),
        spec("Lunge + waves/diamond", "lunge", "waves", "diamond"),
    ],
};
const CYCLE_LEN = 6;
// Chat lines this close together belong to the same spec. Observed: a spec's lines can be
// ~4s apart (lunge -> meatball/waves) while separate specs are >= ~11s apart.
const SPEC_GROUP_MS = 7000;

let specPhase: 4 | 5 | null = null;  // which cycle is active
let specIndex = 0;                    // index of the NEXT spec (0-based)

// The spec currently being heard in chat (its lines can arrive over a few seconds).
let group: { at: number, startIndex: number, tags: Set<SpecTag> } | null = null;

// After the boss dies its phase box can linger, so ignore P4/P5 until a new fight starts
// (welcome line, an earlier phase, or the box disappearing).
let fightOver = false;

/** Clears the spec cycle. `dead` = boss died (keep it cleared until the next fight). */
function resetFight(dead: boolean) {
    specPhase = null; specIndex = 0; group = null;
    fightOver = dead;
    renderSpecs();
}

/**
 * A spec line was read from chat. Lines within SPEC_GROUP_MS are one spec: we pick the
 * first spec at/after where we were that has all the tags heard so far, and move past it.
 * That self-corrects if we ever drift (e.g. bleed + meatball can only be P4 #4).
 */
function onSpecTag(tag: SpecTag) {
    if (tag === "death") { resetFight(true); return; }
    if (tag === "newfight") { resetFight(false); return; }
    if (specPhase === null || tag === "persist") return;
    const now = Date.now();
    if (!group || now - group.at > SPEC_GROUP_MS) {
        group = { at: now, startIndex: specIndex, tags: new Set() };
    }
    group.at = now;
    group.tags.add(tag);

    const cycle = CYCLES[specPhase];
    const heard = Array.from(group.tags);
    for (let step = 0; step < CYCLE_LEN; step++) {
        const k = (group.startIndex + step) % CYCLE_LEN;
        if (heard.every(t => cycle[k].tags.indexOf(t) !== -1)) {
            specIndex = (k + 1) % CYCLE_LEN;
            break;
        }
    }
    renderSpecs();
}

const chat = new SpecChat(onSpecTag);

// Hook for offline tests / devtools: feed fake phases and chat lines.
(window as any).specDebug = {
    phase: (p: number) => updateSpecPhase(p),
    chat: (line: string) => { const t = matchSpecLine(line); if (t) onSpecTag(t); return t; },
    state: () => ({ specPhase, specIndex, fightOver, next: specPhase ? CYCLES[specPhase][specIndex].name : null }),
    resetGroup: () => { group = null; },
};

const specEl = document.getElementById("spec") as HTMLDivElement;
const specLabelEl = document.getElementById("spec-label") as HTMLDivElement;
const specNextEl = document.getElementById("spec-next") as HTMLDivElement;
const specThenEl = document.getElementById("spec-then") as HTMLDivElement;

/** Call when a spec has happened: move on to the next one in the cycle. */
function advanceSpec(by = 1) {
    if (specPhase === null) return;
    specIndex = (specIndex + by + CYCLE_LEN) % CYCLE_LEN;
    group = null;
    renderSpecs();
}
(document.getElementById("spec-adv") as HTMLButtonElement).addEventListener("click", () => advanceSpec(1));
(document.getElementById("spec-back") as HTMLButtonElement).addEventListener("click", () => advanceSpec(-1));

function updateSpecPhase(phase: number | null) {
    if (phase === 1 || phase === 2 || phase === 3) fightOver = false;
    if (fightOver) return;
    if (phase === 4 && specPhase !== 4) {
        specPhase = 4; specIndex = 0; group = null;   // fresh P4: start of cycle
    } else if (phase === 5 && specPhase !== 5) {
        specPhase = 5; group = null;                  // carry position over from P4
    } else if (phase === 1 || phase === 2 || phase === 3) {
        specPhase = null; specIndex = 0; group = null;
    }
    renderSpecs();
}

function renderSpecs() {
    specEl.hidden = specPhase === null;
    if (specPhase === null) return;
    const cycle = CYCLES[specPhase];
    specLabelEl.textContent = `P${specPhase} next spec (${specIndex + 1}/${CYCLE_LEN})`;
    specNextEl.textContent = cycle[specIndex].name;
    specThenEl.textContent = `then: ${cycle[(specIndex + 1) % CYCLE_LEN].name}`;
}

function tick() {
    if (!window.alt1) return;
    if (!alt1.permissionPixel) { setStatus("Pixel permission needed", ""); return; }
    if (!alt1.rsLinked) { setStatus("RuneScape not found", ""); return; }
    if (!needles) { setStatus("Loading…", ""); return; }

    chat.tick();
    const now = Date.now();
    let phase = checkAtLastPos(needles);
    if (phase === null && now - lastFullScan >= FULL_SCAN_MS) {
        lastFullScan = now;
        if (scanFullScreen(needles)) phase = checkAtLastPos(needles);
    }

    if (phase !== null) {
        lastSeen = now;
        shownPhase = phase;
    } else if (now - lastSeen > HOLD_MS) {
        shownPhase = null;
    }

    if (phase !== null && phase !== 0) updateSpecPhase(phase);
    else if (now - lastSeen > BOSS_GONE_MS && (specPhase !== null || fightOver)) {  // boss gone
        specPhase = null; fightOver = false; renderSpecs();
    }

    if (shownPhase === null) setStatus("No boss phase shown", "watching");
    else if (shownPhase === 0) setStatus("Phase: ?", "watching");
    else setStatus(`Phase ${shownPhase}`, "watching");
}

if (window.alt1) {
    alt1.identifyAppUrl("./appconfig.json");
    setStatus("No boss phase shown", "watching");
    setInterval(tick, TICK_MS);
} else {
    const url = new URL("./appconfig.json", document.location.href).href;
    statusEl.innerHTML = `Open in Alt1: <a style="color:#c9b98a" href="alt1://addapp/${url}">add app</a>`;
    if (location.hash === "#preview") { specPhase = 4; specIndex = 1; renderSpecs(); }
}

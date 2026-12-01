import * as a1lib from "alt1";
import ChatBoxReader from "alt1/chatbox";

/** Things the boss says in chat. Tiles has no line (it always comes with bleed). */
export type SpecTag = "bleed" | "crosscut" | "lunge" | "meatball" | "waves" | "diamond" | "mindflail" | "persist"
    | "death"      // boss died
    | "newfight";  // new instance session started (also covers a failed kill)

// Matched against a normalised line (lowercase letters only, 0->o and i/j/! folded to l to absorb OCR slips).
const PHRASES: { tag: SpecTag, text: string }[] = [
    { tag: "lunge", text: "Nowhere is beyond our reach" },
    { tag: "crosscut", text: "Fall in line" },
    { tag: "crosscut", text: "Suffer unto me" },
    { tag: "meatball", text: "Bear the crimson mark" },
    { tag: "bleed", text: "Your blood becomes tribute" },
    { tag: "diamond", text: "Let the sanguine engulf you" },
    { tag: "waves", text: "Drown in blood" },
    { tag: "mindflail", text: "Your mind betrays you" },
    { tag: "persist", text: "We must persist" },
    { tag: "death", text: "This cannot be" },
    { tag: "newfight", text: "Welcome to your session against" },
].map(p => ({ tag: p.tag as SpecTag, text: normalise(p.text) }));

function normalise(s: string) {
    return s.toLowerCase().replace(/[^a-z0|!]/g, "").replace(/0/g, "o").replace(/[ij|!]/g, "l");
}

export function matchSpecLine(line: string): SpecTag | null {
    const n = normalise(line);
    for (const p of PHRASES) if (n.includes(p.text)) return p.tag;
    return null;
}

const FIND_RETRY_MS = 2000;

export class SpecChat {
    private reader = new ChatBoxReader();
    private lastFindAttempt = 0;
    constructor(private onTag: (tag: SpecTag) => void) {
        this.reader.diffRead = true;
        this.reader.diffReadUseTimestamps = true;
        // Only the colours we need (fewer colours = more accurate OCR), measured in-game.
        this.reader.readargs = {
            colors: [
                a1lib.mixColor(153, 255, 153),  // boss message text (pale green)
                a1lib.mixColor(131, 19, 56),    // "Lady Karmina Ghrazi" name
                a1lib.mixColor(109, 87, 135),   // "Lord Vasily Ghrazi" name
                a1lib.mixColor(255, 255, 255),  // white (system lines, keeps diff-reading stable)
                a1lib.mixColor(127, 169, 255),  // timestamps
            ],
        };
    }

    /** Call regularly. Finds the chatbox if needed, then reads new lines. */
    tick() {
        if (!this.reader.pos) {
            const now = Date.now();
            if (now - this.lastFindAttempt < FIND_RETRY_MS) return;
            this.lastFindAttempt = now;
            try { this.reader.find(); } catch { /* not visible yet */ }
            return;
        }
        let lines: { text: string }[] | null = null;
        try { lines = this.reader.read(); } catch { /* chatbox moved/hidden */ }
        if (!lines) return;
        for (const l of lines) {
            const text = l.text.trim();
            if (!text) continue;
            const tag = matchSpecLine(text);
            if (tag) this.onTag(tag);
        }
    }
}

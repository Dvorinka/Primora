// Glyph noise and the frames of the decipher effect. Pure, so it can be tested
// and shared by the header band, headings, sealed values and skeletons.

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Small seeded generator (mulberry32). The same seed always draws the same noise. */
export function seeded(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function noise(length: number, random: () => number): string {
  let out = "";
  for (let i = 0; i < length; i++) out += GLYPHS[Math.floor(random() * GLYPHS.length)];
  return out;
}

/**
 * One frame of `text` being deciphered. Letters settle left to right, spaces
 * and punctuation never scramble, so word shapes stay readable throughout.
 */
export function decipherFrame(text: string, progress: number, random: () => number): string {
  if (progress >= 1) return text;
  const settled = Math.floor(text.length * Math.max(0, progress));
  let out = text.slice(0, settled);
  for (let i = settled; i < text.length; i++) {
    out += /[\p{L}\p{N}]/u.test(text[i]) ? noise(1, random) : text[i];
  }
  return out;
}

/** Five-letter groups, the way cipher traffic was written down. */
export function cipherGroups(seed: string, groups: number): string {
  const random = seeded(seed);
  return Array.from({ length: groups }, () => noise(5, random)).join(" ");
}

export function reducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Calls `frame` with 0..1 about 25 times a second, then once with 1. Returns a stop function. */
export function play(duration: number, frame: (progress: number) => void): () => void {
  if (reducedMotion() || typeof requestAnimationFrame !== "function") {
    frame(1);
    return () => {};
  }
  let id = 0;
  let last = 0;
  const start = performance.now();
  const tick = (now: number) => {
    const progress = Math.min(1, (now - start) / duration);
    if (progress === 1 || now - last > 40) {
      last = now;
      frame(progress);
    }
    if (progress < 1) id = requestAnimationFrame(tick);
  };
  frame(0);
  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}

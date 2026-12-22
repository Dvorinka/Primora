import { describe, expect, it } from "vitest";
import { HOLES, holesAt, PHRASES, read, SIZE } from "../grille";
import { cipherGroups, decipherFrame, seeded } from "../noise";

describe("turning grille", () => {
  it("covers all 64 cells once across four quarter turns", () => {
    expect(HOLES.length).toBe(16);
    const seen = new Set<string>();
    for (let turn = 0; turn < 4; turn++) {
      for (const [r, c] of holesAt(turn)) {
        const key = `${r},${c}`;
        expect(seen.has(key)).toBe(false);
        seen.add(key);
      }
    }
    expect(seen.size).toBe(SIZE * SIZE);
  });

  it("uncovers each phrase in sequence", () => {
    PHRASES.forEach((words, turn) => {
      expect(read(turn)).toBe(words.join(""));
    });
  });
});

describe("noise and decipher", () => {
  it("produces deterministic seeded noise and cipher groups", () => {
    expect(cipherGroups("STRIPE_SECRET", 3)).toBe(cipherGroups("STRIPE_SECRET", 3));
    expect(cipherGroups("STRIPE_SECRET", 3)).not.toBe(cipherGroups("OTHER_SECRET", 3));
  });

  it("keeps punctuation intact and settles cleanly at progress 1", () => {
    const sample = "API key: prm_1234";
    const mid = decipherFrame(sample, 0.5, seeded("mid"));
    expect(mid.slice(0, 8)).toBe("API key:");
    expect(mid[8]).toBe(" ");
    expect(decipherFrame(sample, 1, seeded("done"))).toBe(sample);
  });
});

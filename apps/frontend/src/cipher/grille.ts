// A real 8x8 turning grille (Fleissner, 1881). Sixteen holes are cut so that
// four quarter turns uncover all 64 letters, each exactly once.

export const SIZE = 8;

export const PHRASES = [
  ["YOUR", "DATA", "STAYS", "PUT"],
  ["AGENTS", "SEE", "WINDOWS"],
  ["EACH", "READ", "IS", "LOGGED"],
  ["ONE", "HOST", "RUNS", "IT", "ALL"],
] as const;

export type Cell = readonly [row: number, column: number];

export function turn([row, column]: Cell, times = 1): Cell {
  let cell: Cell = [row, column];
  for (let i = 0; i < times % 4; i++) cell = [cell[1], SIZE - 1 - cell[0]];
  return cell;
}

/** The holes, in the resting position. One from each group of four cells that swap on a turn. */
export const HOLES: readonly Cell[] = (() => {
  // Which of the four positions to cut, for each cell of the top-left quarter.
  const cut = [1, 3, 0, 2, 2, 0, 3, 1, 0, 2, 1, 3, 3, 1, 2, 0];
  const holes = cut.map((times, i) => turn([Math.floor(i / 4), i % 4], times));
  return holes.sort(byReading);
})();

function byReading(a: Cell, b: Cell): number {
  return a[0] - b[0] || a[1] - b[1];
}

export function holesAt(turns: number): Cell[] {
  return HOLES.map((cell) => turn(cell, turns)).sort(byReading);
}

/** The 64 letters under the card, enciphered from the four phrases. */
export const CIPHERTEXT: readonly string[] = (() => {
  const letters = new Array<string>(SIZE * SIZE).fill("");
  PHRASES.forEach((words, turns) => {
    const plain = words.join("");
    holesAt(turns).forEach(([row, column], i) => {
      letters[row * SIZE + column] = plain[i];
    });
  });
  return letters;
})();

export function read(turns: number): string {
  return holesAt(turns)
    .map(([row, column]) => CIPHERTEXT[row * SIZE + column])
    .join("");
}

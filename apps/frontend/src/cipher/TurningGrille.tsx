import { For, createSignal, onCleanup, onMount } from "solid-js";
import { CIPHERTEXT, HOLES, PHRASES, SIZE } from "./grille";
import { reducedMotion } from "./noise";

/** The working grille from the sign-in page. Each quarter turn uncovers the next line. */
export function TurningGrille() {
  const [turns, setTurns] = createSignal(0);
  const isHole = (i: number) => HOLES.some(([row, column]) => row * SIZE + column === i);
  const card = () => {
    const cell = 10;
    const holes = CIPHERTEXT.map((_, i) => i)
      .filter(isHole)
      .map((i) => `M${(i % SIZE) * cell + 0.7} ${Math.floor(i / SIZE) * cell + 0.7}h8.6v8.6h-8.6z`)
      .join("");
    return `M-3 -3H74L83 6V83H-3Z${holes}`;
  };

  // Turns by itself until someone takes over.
  let timer: ReturnType<typeof setInterval> | undefined;
  onMount(() => {
    if (!reducedMotion()) timer = setInterval(() => setTurns((n) => n + 1), 4200);
  });
  onCleanup(() => clearInterval(timer));

  const phrase = () => PHRASES[turns() % 4].join(" ");

  return (
    <div class="grille">
      <button
        type="button"
        class="grille-face"
        aria-label={`Turning grille. It reads: ${phrase()}. Press to turn it.`}
        onClick={() => {
          clearInterval(timer);
          setTurns((n) => n + 1);
        }}
      >
        <span class="grille-letters" aria-hidden="true">
          <For each={CIPHERTEXT}>{(letter) => <span>{letter}</span>}</For>
        </span>
        <svg class="grille-card" viewBox="-3 -3 86 86" aria-hidden="true" style={{ transform: `rotate(${turns() * 90}deg)` }}>
          <path d={card()} fill-rule="evenodd" />
        </svg>
      </button>
      <p class="grille-line" aria-hidden="true">{phrase()}</p>
    </div>
  );
}

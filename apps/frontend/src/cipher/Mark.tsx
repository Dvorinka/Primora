/** The mark: a notched card with four holes, one from each group a quarter turn swaps. */
export const MARK_PATH = "M0 0H46L64 18V64H0ZM45 19V32H32V45H6V58H32V45H45V32H58V19Z";

export function Mark(props: { class?: string; turns?: number }) {
  return (
    <svg
      class={`mark ${props.class ?? ""}`}
      viewBox="0 0 64 64"
      aria-hidden="true"
      style={{ transform: `rotate(${(props.turns ?? 0) * 90}deg)` }}
    >
      <path d={MARK_PATH} fill="currentColor" fill-rule="evenodd" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span class="wordmark">
      <Mark class="size-5" />
      Grille
    </span>
  );
}

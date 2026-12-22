import { createEffect, createSignal, on, onCleanup } from "solid-js";
import { decipherFrame, play } from "./noise";

/** Text that arrives as cipher letters and settles. Screen readers get the real text only. */
export function Decipher(props: { text: string; duration?: number; class?: string }) {
  const [shown, setShown] = createSignal(props.text);
  let stop = () => {};
  createEffect(
    on(
      () => props.text,
      (text) => {
        stop();
        stop = play(props.duration ?? 420, (progress) => setShown(decipherFrame(text, progress, Math.random)));
      },
    ),
  );
  onCleanup(() => stop());
  return (
    <span class={props.class}>
      <span class="sr-only">{props.text}</span>
      <span aria-hidden="true">{shown()}</span>
    </span>
  );
}

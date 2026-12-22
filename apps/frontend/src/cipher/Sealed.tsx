import { Show, createEffect, createSignal, on, onCleanup } from "solid-js";
import { Decipher } from "./Decipher";
import { cipherGroups } from "./noise";

const OPEN_FOR = 12;

/**
 * A stored value, shown as cipher groups. The groups come from the name, never
 * from the value. Opening it deciphers the value and seals it again after 12 seconds.
 */
export function Sealed(props: { name: string; value?: string; onSeal: () => void }) {
  const [left, setLeft] = createSignal(OPEN_FOR);
  createEffect(
    on(
      () => props.value,
      (value) => {
        if (value === undefined) return;
        setLeft(OPEN_FOR);
        const timer = setInterval(() => {
          if (setLeft((n) => n - 1) <= 0) props.onSeal();
        }, 1000);
        onCleanup(() => clearInterval(timer));
      },
    ),
  );
  return (
    <Show
      when={props.value !== undefined}
      fallback={<span class="sealed" role="img" aria-label="Sealed">{cipherGroups(props.name, 3)}</span>}
    >
      <span class="opened">
        <Decipher text={props.value!} />
        <span class="opened-timer" title="Seals again when this runs out">{left()}s</span>
      </span>
    </Show>
  );
}

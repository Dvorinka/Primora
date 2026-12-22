import { For, createEffect, createMemo, createSignal, on, onCleanup } from "solid-js";
import { decipherFrame, noise, play, seeded } from "./noise";

const ROWS = 4;
const COLUMNS = 90;
const TITLE_ROW = 2;

/** Page header: a strip of ciphertext with the page name showing through it. */
export function CipherBand(props: { title: string }) {
  const settled = createMemo(() => {
    const random = seeded(props.title);
    return Array.from({ length: ROWS }, () => noise(COLUMNS, random));
  });
  const [rows, setRows] = createSignal(settled());
  const [title, setTitle] = createSignal(props.title);

  let stop = () => {};
  createEffect(
    on(
      () => props.title,
      (text) => {
        stop();
        stop = play(460, (progress) => {
          setTitle(decipherFrame(text, progress, Math.random));
          setRows(progress === 1 ? settled() : settled().map((row) => decipherFrame(row, progress, Math.random)));
        });
      },
    ),
  );
  onCleanup(() => stop());

  return (
    <div class="band">
      <For each={rows()}>{(row) => <div class="band-row" aria-hidden="true">{row}</div>}</For>
      <h1 class="band-title" style={{ "--row": TITLE_ROW }}>
        <span class="sr-only">{props.title}</span>
        <For each={[...title()]}>{(letter) => <span aria-hidden="true">{letter}</span>}</For>
      </h1>
    </div>
  );
}

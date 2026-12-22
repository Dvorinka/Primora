import { For, Show, createEffect, createUniqueId, onCleanup, type JSX, type ParentProps } from "solid-js";
import { cipherGroups } from "../cipher/noise";
import { useWorkspace } from "../app/workspace";
import { Button, IconButton } from "./controls";
import { IconClose, IconRefresh } from "./icons";

/** What sits under the header band: one line on what the page is for, and its actions. */
export function PageIntro(props: ParentProps<{ actions?: JSX.Element }>) {
  return (
    <div class="intro">
      <p>{props.children}</p>
      <Show when={props.actions}><div class="actions">{props.actions}</div></Show>
    </div>
  );
}

export function Plate(props: ParentProps<{ title?: JSX.Element; note?: JSX.Element; actions?: JSX.Element; class?: string }>) {
  return (
    <section class={`plate ${props.class ?? ""}`}>
      <Show when={props.title}>
        <header class="plate-head">
          <div class="min-w-0">
            <h2>{props.title}</h2>
            <Show when={props.note}><p>{props.note}</p></Show>
          </div>
          <Show when={props.actions}><div class="actions">{props.actions}</div></Show>
        </header>
      </Show>
      {props.children}
    </section>
  );
}

export type TagTone = "ok" | "bad" | "warn" | "lit" | "plain";

export function Tag(props: ParentProps<{ tone?: TagTone }>) {
  return <span class={`tag tag-${props.tone ?? "plain"}`}>{props.children}</span>;
}

/** Table on wide screens, stacked rows on narrow ones. Cells name their column with data-label.
 *  `raw` keeps the grid at any width, for query results. */
export function Table(props: ParentProps<{ columns: readonly string[]; label: string; raw?: boolean }>) {
  return (
    <div class={`table-wrap ${props.raw ? "table-raw" : ""}`}>
      <table aria-label={props.label}>
        <thead>
          <tr><For each={props.columns}>{(column) => <th scope="col">{column || <span class="sr-only">Actions</span>}</th>}</For></tr>
        </thead>
        <tbody>{props.children}</tbody>
      </table>
    </div>
  );
}

export function Empty(props: ParentProps<{ title: string; action?: JSX.Element }>) {
  return (
    <div class="empty">
      <h3>{props.title}</h3>
      <p>{props.children}</p>
      {props.action}
    </div>
  );
}

/** Loading rows, drawn as cipher text that has not been read yet. */
export function Loading(props: { rows?: number; label?: string }) {
  return (
    <div class="loading" role="status">
      <span class="sr-only">{props.label ?? "Loading"}</span>
      <For each={Array.from({ length: props.rows ?? 4 })}>
        {(_, i) => <div aria-hidden="true">{cipherGroups(`row ${i()}`, 9)}</div>}
      </For>
    </div>
  );
}

interface Loadable<T> {
  data: () => T | undefined;
  error: () => string;
  reload: () => Promise<void>;
}

/** Loading, failed and empty states for one fetched list, so no page forgets one. */
export function Listing<T>(props: {
  from: Loadable<T[]>;
  empty: JSX.Element;
  rows?: number;
  children: (items: () => T[]) => JSX.Element;
}) {
  return (
    <Show when={!props.from.error()} fallback={<Failed text={props.from.error()} retry={props.from.reload} />}>
      <Show when={props.from.data()} fallback={<Loading rows={props.rows} />}>
        {(items) => <Show when={items().length > 0} fallback={props.empty}>{props.children(items)}</Show>}
      </Show>
    </Show>
  );
}

export function Failed(props: { text: string; retry?: () => Promise<void> }) {
  return (
    <div class="failed" role="alert">
      <p>{props.text}</p>
      <Show when={props.retry}>
        <Button small onClick={() => void props.retry!()}><IconRefresh />Try again</Button>
      </Show>
    </div>
  );
}

/** A panel that slides in from the right. Native dialog: focus trap and Escape come with it. */
export function Sheet(props: ParentProps<{ open: boolean; onClose: () => void; title: string; note?: JSX.Element; wide?: boolean }>) {
  return (
    <Show when={props.open}>
      <SheetBody {...props} />
    </Show>
  );
}

function SheetBody(props: ParentProps<{ onClose: () => void; title: string; note?: JSX.Element; wide?: boolean }>) {
  const ws = useWorkspace();
  const id = createUniqueId();
  let dialog!: HTMLDialogElement;
  createEffect(() => {
    ws.clearFailure();
    dialog.showModal();
    onCleanup(() => dialog.close());
  });
  return (
    <dialog
      ref={dialog}
      class={`sheet ${props.wide ? "sheet-wide" : ""}`}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        props.onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === dialog) props.onClose();
      }}
    >
      <div class="sheet-inner">
        <header class="sheet-head">
          <div class="min-w-0">
            <h2 id={id}>{props.title}</h2>
            <Show when={props.note}><p>{props.note}</p></Show>
          </div>
          <IconButton label="Close" onClick={() => props.onClose()}><IconClose /></IconButton>
        </header>
        <Show when={ws.failure()}><p class="failed" role="alert">{ws.failure()}</p></Show>
        {props.children}
      </div>
    </dialog>
  );
}

/** Form inside a sheet: fields, then the actions pinned at the end. */
export function SheetForm(props: ParentProps<{ onSubmit: () => void; submit: string; busy?: boolean; disabled?: boolean; onCancel: () => void; extra?: JSX.Element }>) {
  return (
    <form
      class="sheet-form"
      onSubmit={(event) => {
        event.preventDefault();
        props.onSubmit();
      }}
    >
      {props.children}
      <footer class="sheet-actions">
        {props.extra}
        <Button tone="quiet" onClick={() => props.onCancel()}>Cancel</Button>
        <Button tone="primary" type="submit" busy={props.busy} disabled={props.disabled}>{props.submit}</Button>
      </footer>
    </form>
  );
}

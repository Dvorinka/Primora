import type { ApiKey } from "@grille/api-client";
import { For } from "solid-js";

export const SCOPES = [
  { id: "ingest", label: "ingest", about: "Send telemetry, see nothing" },
  { id: "read", label: "read", about: "Look at everything in the project" },
  { id: "write", label: "write", about: "Read, ingest and change data" },
  { id: "admin", label: "admin", about: "Everything, including keys and members" },
] as const;

/** The windows a set of scopes really opens. Write includes reading and ingest, admin includes all. */
export function openWindows(scopes: ApiKey["scopes"] | readonly string[]): Set<string> {
  const given = new Set<string>(scopes?.length ? scopes : ["admin"]);
  if (given.has("admin")) return new Set(["ingest", "read", "write", "admin"]);
  if (given.has("write")) return new Set(["ingest", "read", "write"]);
  return given;
}

export function Windows(props: { scopes: ApiKey["scopes"] | readonly string[] }) {
  const open = () => openWindows(props.scopes);
  return (
    <div class="windows" role="img" aria-label={`Access: ${[...open()].join(", ")}`}>
      <For each={SCOPES}>{(scope) => <span data-open={open().has(scope.id) ? "" : undefined}>{scope.label}</span>}</For>
    </div>
  );
}

/** Choosing one level of access. Picking a level shows every window it opens. */
export function WindowPicker(props: { value: string; onPick: (scope: string) => void }) {
  const open = () => openWindows([props.value]);
  return (
    <div class="field">
      <span class="field-label" id="access">Access</span>
      <div class="windows" role="group" aria-labelledby="access">
        <For each={SCOPES}>
          {(scope) => (
            <button type="button" aria-pressed={props.value === scope.id} data-open={open().has(scope.id) ? "" : undefined} onClick={() => props.onPick(scope.id)}>
              {scope.label}
            </button>
          )}
        </For>
      </div>
      <p class="hint">{SCOPES.find((scope) => scope.id === props.value)?.about}.</p>
    </div>
  );
}

import { Show } from "solid-js";
import { Gate } from "./app/Gate";
import { Shell } from "./app/Shell";
import { sessionPending, user } from "./app/session";
import { WorkspaceProvider } from "./app/workspace";
import { Mark } from "./cipher/Mark";

export default function App() {
  return (
    <Show when={!sessionPending()} fallback={<div class="waiting" role="status" aria-label="Checking your session"><Mark /></div>}>
      <Show when={user()?.id} fallback={<Gate />}>
        <WorkspaceProvider><Shell /></WorkspaceProvider>
      </Show>
    </Show>
  );
}

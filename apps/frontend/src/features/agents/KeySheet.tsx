import { Show } from "solid-js";
import { useWorkspace } from "../../app/workspace";
import { Decipher } from "../../cipher/Decipher";
import { Button, CopyButton } from "../../ui/controls";
import { Sheet } from "../../ui/layout";
import { Windows } from "./windows";

/** Shows a new key once, wherever it was cut from. */
export function KeySheet() {
  const ws = useWorkspace();
  const close = () => ws.setNewKey(undefined);
  return (
    <Sheet open={!!ws.newKey()} onClose={close} title="Your new key" note="This is the only time it can be read. The server keeps a fingerprint, not the key.">
      <Show when={ws.newKey()}>
        {(key) => (
          <>
            <p class="secret"><Decipher text={key().secret} duration={700} /></p>
            <Windows scopes={key().scopes} />
            <p class="hint">Send it as the <code>X-Grille-Key</code> header. If it leaks, revoke {key().name} under Agents.</p>
            <div class="sheet-actions">
              <Button tone="quiet" onClick={close}>I have stored it</Button>
              <CopyButton tone="primary" text={key().secret} label="Copy the key">Copy the key</CopyButton>
            </div>
          </>
        )}
      </Show>
    </Sheet>
  );
}

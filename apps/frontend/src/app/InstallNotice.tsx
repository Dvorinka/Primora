import { Show, createSignal, onCleanup, onMount } from "solid-js";
import { Button } from "../ui/controls";

// Chromium fires `beforeinstallprompt` once manifest + service worker pass
// installability checks. Stash the event and let the banner trigger it —
// the native mini-infobar is easy to miss.
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "grille_pwa_install_dismissed";

export function InstallNotice() {
  const [deferred, setDeferred] = createSignal<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = createSignal(localStorage.getItem(DISMISS_KEY) === "1");

  onMount(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      // SAFETY: the listener is only attached to "beforeinstallprompt", whose
      // event always carries prompt()/userChoice.
      setDeferred(event as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    onCleanup(() => window.removeEventListener("beforeinstallprompt", handler));
  });

  const install = async () => {
    const event = deferred();
    if (!event) return;
    await event.prompt();
    if ((await event.userChoice).outcome === "accepted") setDeferred(null);
  };

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  };

  return (
    <Show when={deferred() && !dismissed()}>
      <div class="notice">
        <p>Install Grille to open it like any other app.</p>
        <div class="actions">
          <Button small tone="primary" onClick={() => void install()}>Install</Button>
          <Button small tone="quiet" onClick={dismiss}>Not now</Button>
        </div>
      </div>
    </Show>
  );
}

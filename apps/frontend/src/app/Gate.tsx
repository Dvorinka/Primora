import { For, Show, createEffect, createResource, createSignal } from "solid-js";
import { Wordmark } from "../cipher/Mark";
import { TurningGrille } from "../cipher/TurningGrille";
import { errorMessage } from "../lib/api";
import { authClient } from "../lib/auth-client";
import { enableDemoMode } from "../lib/demo-mode";
import { Button, Input } from "../ui/controls";
import { LogoDiscord, LogoGithub, LogoGoogle, LogoMicrosoft } from "../ui/icons";
import { loadPublicInstance } from "./session";

const PROVIDERS = [
  { id: "github", label: "GitHub", logo: LogoGithub },
  { id: "google", label: "Google", logo: LogoGoogle },
  { id: "discord", label: "Discord", logo: LogoDiscord },
  { id: "microsoft", label: "Microsoft", logo: LogoMicrosoft },
] as const;

/** Sign in, sign up, or create the first administrator. */
export function Gate() {
  const [instance] = createResource(loadPublicInstance);
  const [mode, setMode] = createSignal<"sign-in" | "sign-up">("sign-in");
  const [form, setForm] = createSignal({ name: "", email: "", password: "" });
  const [error, setError] = createSignal("");
  const [busy, setBusy] = createSignal(false);

  const first = () => instance()?.bootstrap_required ?? false;
  // An unknown instance keeps sign-up visible. The server decides anyway.
  const canSignUp = () => !instance() || first() || instance()!.signup_enabled;
  const signingUp = () => first() || (mode() === "sign-up" && canSignUp());
  const providers = () => PROVIDERS.filter((provider) => instance()?.social_providers?.includes(provider.id));

  createEffect(() => {
    mode();
    setError("");
  });

  const attempt = async (task: () => Promise<{ error?: { message?: string } | null }>) => {
    setBusy(true);
    setError("");
    try {
      // better-auth resolves with { error } for refused requests instead of throwing.
      const result = await task();
      if (result.error) setError(result.error.message ?? "That did not work. Check the details and try again");
    } catch (cause) {
      setError(errorMessage(cause, "The server did not answer"));
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    void attempt(() => (signingUp() ? authClient.signUp.email(form()) : authClient.signIn.email({ email: form().email, password: form().password })));
  };

  const set = (field: "name" | "email" | "password") => (event: InputEvent & { currentTarget: HTMLInputElement }) =>
    setForm((all) => ({ ...all, [field]: event.currentTarget.value }));

  return (
    <div class="gate">
      <aside class="gate-show">
        <TurningGrille />
        <p>A grille is a card with holes in it. Lay it over a page of noise and only the message shows. This server does that with your data: people and agents see the windows you cut for them.</p>
      </aside>
      <main class="gate-form">
        <Wordmark />
        <h1>{first() ? "Create the first account" : signingUp() ? "Create your account" : "Sign in"}</h1>
        <Show when={first()}><p>This server is new. The first account runs it.</p></Show>
        <form onSubmit={submit}>
          <Show when={signingUp()}>
            <Input label="Name" autocomplete="name" required value={form().name} onInput={set("name")} />
          </Show>
          <Input label="Email" type="email" autocomplete="email" required value={form().email} onInput={set("email")} />
          <Input
            label="Password"
            type="password"
            autocomplete={signingUp() ? "new-password" : "current-password"}
            minlength={8}
            required
            value={form().password}
            onInput={set("password")}
          />
          <Show when={error()}><p class="failed" role="alert">{error()}</p></Show>
          <Button tone="primary" type="submit" busy={busy()}>{busy() ? "Checking" : signingUp() ? "Create account" : "Sign in"}</Button>
        </form>
        <Show when={providers().length > 0}>
          <div class="gate-providers">
            <For each={providers()}>
              {(provider) => (
                <Button busy={busy()} onClick={() => void attempt(() => authClient.signIn.social({ provider: provider.id, callbackURL: location.pathname }))}>
                  <provider.logo />
                  {provider.label}
                </Button>
              )}
            </For>
          </div>
        </Show>
        <div class="gate-other">
          <Show when={canSignUp() && !first()}>
            <button type="button" class="link" onClick={() => setMode(signingUp() ? "sign-in" : "sign-up")}>
              {signingUp() ? "I already have an account" : "Create an account"}
            </button>
          </Show>
          <button type="button" class="link" onClick={enableDemoMode}>Look around with demo data</button>
        </div>
      </main>
    </div>
  );
}

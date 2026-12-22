import { OpenAPI } from "@grille/api-client";
import { createEffect, createMemo, createSignal, on, onCleanup } from "solid-js";
import { errorMessage } from "../lib/api";
import { fetchApiToken } from "../lib/auth-client";
import { demoService, isDemoMode } from "../lib/demo-mode";

export const demo = isDemoMode();

/** The real generated service, or the in-browser copy when demo mode is on. */
export function api<T>(service: T): T {
  // SAFETY: DemoService implements the generated static methods it stands in for.
  return demo ? (demoService as unknown as T) : service;
}

export interface Fetched<T> {
  data: () => T | undefined;
  error: () => string;
  loading: () => boolean;
  reload: () => Promise<void>;
}

/**
 * Loads whenever `source` changes. A source of undefined means "not yet".
 * Failures end up in error() and never throw into rendering. A slow answer to
 * an old question is dropped. `keep` leaves the last answer up while paging.
 */
export function createFetch<S, T>(source: () => S | undefined, load: (source: S) => Promise<T>, options?: { keep?: boolean }): Fetched<T> {
  const [data, setData] = createSignal<T>();
  const [error, setError] = createSignal("");
  const [loading, setLoading] = createSignal(false);
  const current = createMemo(source, undefined, { equals: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
  let asked = 0;

  const reload = async () => {
    const question = current();
    const id = ++asked;
    if (question === undefined) return;
    setLoading(true);
    try {
      const answer = await load(question);
      if (id !== asked) return;
      setData(() => answer);
      setError("");
    } catch (cause) {
      if (id === asked) setError(errorMessage(cause, "Could not load this"));
    } finally {
      if (id === asked) setLoading(false);
    }
  };

  createEffect(
    on(current, () => {
      if (!options?.keep) setData(undefined);
      setError("");
      void reload();
    }),
  );
  onCleanup(() => asked++);
  return { data, error, loading, reload };
}

/** Server-sent events for one project path. Returns whether the stream is open. */
export function createStream<T>(path: () => string | undefined, onEvent: (event: T) => void): () => boolean {
  const [live, setLive] = createSignal(false);
  createEffect(
    on(path, (target) => {
      if (!target || demo) return;
      let source: EventSource | undefined;
      let closed = false;
      fetchApiToken()
        .then((token) => {
          if (closed || !token) return;
          source = new EventSource(`${OpenAPI.BASE}${target}?token=${encodeURIComponent(token)}`);
          source.onopen = () => setLive(true);
          source.onerror = () => setLive(false);
          source.addEventListener("event", (message) => {
            try {
              onEvent(JSON.parse((message as MessageEvent).data) as T);
            } catch {
              // One malformed frame should not end the stream.
            }
          });
        })
        .catch(() => setLive(false));
      onCleanup(() => {
        closed = true;
        source?.close();
        setLive(false);
      });
    }),
  );
  return live;
}

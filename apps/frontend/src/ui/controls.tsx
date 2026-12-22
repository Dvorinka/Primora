import { For, Show, createSignal, createUniqueId, onCleanup, splitProps, type JSX, type ParentProps } from "solid-js";
import { IconCheck, IconCopy, IconTrash } from "./icons";

type Tone = "primary" | "plain" | "quiet" | "danger";

interface ButtonProps extends JSX.ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: Tone;
  small?: boolean;
  busy?: boolean;
}

export function Button(props: ButtonProps) {
  const [own, rest] = splitProps(props, ["tone", "small", "busy", "class", "type", "disabled", "children"]);
  return (
    <button
      {...rest}
      type={own.type ?? "button"}
      disabled={own.disabled || own.busy}
      aria-busy={own.busy || undefined}
      class={`btn btn-${own.tone ?? "plain"} ${own.small ? "btn-small" : ""} ${own.class ?? ""}`}
    >
      {own.children}
    </button>
  );
}

/** Icon-only button. The label is required because there is no visible text. */
export function IconButton(props: Omit<ButtonProps, "tone"> & { label: string }) {
  const [own, rest] = splitProps(props, ["label", "busy", "class", "disabled", "children", "small"]);
  return (
    <button
      {...rest}
      type="button"
      class={`icon-btn ${own.class ?? ""}`}
      aria-label={own.label}
      title={own.label}
      disabled={own.disabled || own.busy}
    >
      {own.children}
    </button>
  );
}

/** Deletes on the second press. The first press arms it for three seconds. */
export function DeleteButton(props: { label: string; text?: string; onConfirm: () => void; disabled?: boolean }) {
  const [armed, setArmed] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));
  const press = (event: MouseEvent) => {
    event.stopPropagation();
    clearTimeout(timer);
    if (armed()) {
      setArmed(false);
      props.onConfirm();
      return;
    }
    setArmed(true);
    timer = setTimeout(() => setArmed(false), 3000);
  };
  return (
    <button
      type="button"
      class={props.text ? `btn ${armed() ? "btn-danger" : "btn-plain"}` : `icon-btn ${armed() ? "icon-btn-armed" : ""}`}
      aria-label={armed() ? `Press again to confirm: ${props.label}` : props.label}
      title={props.label}
      disabled={props.disabled}
      onClick={press}
      onBlur={() => setArmed(false)}
    >
      <Show when={!armed()} fallback="Sure?">
        <Show when={props.text} fallback={<IconTrash />}>{props.text}</Show>
      </Show>
    </button>
  );
}

export function CopyButton(props: { text: string; label: string; children?: JSX.Element; tone?: Tone }) {
  const [state, setState] = createSignal<"idle" | "done" | "failed">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(props.text);
      setState("done");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 1800);
  };
  const icon = () => (state() === "done" ? <IconCheck /> : <IconCopy />);
  return (
    <Show
      when={props.children}
      fallback={<IconButton label={state() === "failed" ? "Clipboard is blocked" : props.label} onClick={() => void copy()}>{icon()}</IconButton>}
    >
      <Button tone={props.tone} onClick={() => void copy()}>
        {icon()}
        {state() === "done" ? "Copied" : state() === "failed" ? "Clipboard is blocked" : props.children}
      </Button>
    </Show>
  );
}

interface FieldProps {
  label: string;
  hint?: JSX.Element;
  hideLabel?: boolean;
}

function Field(props: ParentProps<FieldProps & { id: string }>) {
  return (
    <div class="field">
      <label for={props.id} class={props.hideLabel ? "sr-only" : "field-label"}>{props.label}</label>
      {props.children}
      <Show when={props.hint}><p class="hint" id={`${props.id}-hint`}>{props.hint}</p></Show>
    </div>
  );
}

const FIELD_KEYS = ["label", "hint", "hideLabel", "class"] as const;

export function Input(props: FieldProps & JSX.InputHTMLAttributes<HTMLInputElement>) {
  const [own, rest] = splitProps(props, FIELD_KEYS);
  const id = createUniqueId();
  return (
    <Field id={id} label={own.label} hint={own.hint} hideLabel={own.hideLabel}>
      <input {...rest} id={id} class={`input ${own.class ?? ""}`} aria-describedby={own.hint ? `${id}-hint` : undefined} />
    </Field>
  );
}

export function Textarea(props: FieldProps & JSX.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const [own, rest] = splitProps(props, FIELD_KEYS);
  const id = createUniqueId();
  return (
    <Field id={id} label={own.label} hint={own.hint} hideLabel={own.hideLabel}>
      <textarea {...rest} id={id} class={`input ${own.class ?? ""}`} aria-describedby={own.hint ? `${id}-hint` : undefined} />
    </Field>
  );
}

export type Option = string | { value: string; label: string };

export function Select(
  props: FieldProps & { options: readonly Option[]; onPick: (value: string) => void } & Omit<JSX.SelectHTMLAttributes<HTMLSelectElement>, "onChange">,
) {
  const [own, rest] = splitProps(props, [...FIELD_KEYS, "options", "onPick", "value"]);
  const id = createUniqueId();
  const value = (option: Option) => (typeof option === "string" ? option : option.value);
  return (
    <Field id={id} label={own.label} hint={own.hint} hideLabel={own.hideLabel}>
      <select {...rest} id={id} class={`input ${own.class ?? ""}`} onChange={(e) => own.onPick(e.currentTarget.value)}>
        <For each={own.options}>
          {(option) => (
            <option value={value(option)} selected={value(option) === own.value}>
              {typeof option === "string" ? option : option.label}
            </option>
          )}
        </For>
      </select>
    </Field>
  );
}

export function Check(props: { label: JSX.Element; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  return (
    <label class="check">
      <input type="checkbox" checked={props.checked} disabled={props.disabled} onChange={(e) => props.onChange(e.currentTarget.checked)} />
      <span>{props.label}</span>
    </label>
  );
}

/** One choice out of a few. Used for tabs, filters and form choices alike. */
export function Choice<T extends string>(props: {
  label: string;
  value: T;
  options: readonly { value: T; label: string; count?: number }[];
  onPick: (value: T) => void;
  tabs?: boolean;
}) {
  return (
    <div class={props.tabs ? "tabs" : "choice"} role="group" aria-label={props.label}>
      <For each={props.options}>
        {(option) => (
          <button type="button" aria-pressed={option.value === props.value} onClick={() => props.onPick(option.value)}>
            {option.label}
            <Show when={option.count !== undefined}><span class="count">{option.count}</span></Show>
          </button>
        )}
      </For>
    </div>
  );
}

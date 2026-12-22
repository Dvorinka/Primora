import { Show, createMemo } from "solid-js";
import {
  SCHEDULE_DEFAULTS,
  dailySchedule,
  describeSchedule,
  everySchedule,
  hourlySchedule,
  readSchedule,
  weekdaySchedule,
  weeklySchedule,
  type ScheduleShape,
} from "../../lib/schedule";
import { Choice, Input, Select } from "../../ui/controls";

const MODES = [
  { value: "interval", label: "Every" },
  { value: "hourly", label: "Hourly" },
  { value: "daily", label: "Daily" },
  { value: "weekdays", label: "Weekdays" },
  { value: "weekly", label: "Weekly" },
] as const;

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const clock = (hour: number, minute: number) => `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

function parseTime(value: string): { hour: number; minute: number } | undefined {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  return match ? { hour: Number(match[1]), minute: Number(match[2]) } : undefined;
}

export function SchedulePicker(props: { value: string; onChange: (value: string) => void }) {
  const shape = createMemo(() => readSchedule(props.value));
  const summary = createMemo(() => describeSchedule(props.value));

  const interval = () => {
    const current = shape();
    return current.mode === "interval" ? current : undefined;
  };
  const hourly = () => {
    const current = shape();
    return current.mode === "hourly" ? current : undefined;
  };
  const atTime = () => {
    const current = shape();
    return current.mode === "daily" || current.mode === "weekdays" || current.mode === "weekly" ? current : undefined;
  };

  const writeTime = (value: string, picked: ScheduleShape) => {
    const time = parseTime(value);
    if (!time) return;
    if (picked.mode === "daily") props.onChange(dailySchedule(time.hour, time.minute));
    else if (picked.mode === "weekdays") props.onChange(weekdaySchedule(time.hour, time.minute));
    else if (picked.mode === "weekly") props.onChange(weeklySchedule(picked.day, time.hour, time.minute));
  };

  return (
    <div class="grid gap-3">
      <div class="field">
        <span class="field-label">How often</span>
        <Choice
          label="How often"
          value={shape().mode === "custom" ? "interval" : shape().mode}
          options={MODES}
          onPick={(mode) => {
            if (shape().mode !== mode) props.onChange(SCHEDULE_DEFAULTS[mode as keyof typeof SCHEDULE_DEFAULTS]);
          }}
        />
      </div>

      <Show when={interval()}>
        {(current) => (
          <div class="halves">
            <Input
              label="Repeat every"
              type="number"
              min={1}
              value={current().every}
              onInput={(e) => {
                const n = Number(e.currentTarget.value);
                if (Number.isInteger(n) && n >= 1) props.onChange(everySchedule(n, current().unit));
              }}
            />
            <Select
              label="Unit"
              value={current().unit}
              options={[
                { value: "m", label: "minutes" },
                { value: "h", label: "hours" },
              ]}
              onPick={(unit) => props.onChange(everySchedule(current().every, unit === "h" ? "h" : "m"))}
            />
          </div>
        )}
      </Show>

      <Show when={hourly()}>
        {(current) => (
          <Input
            label="At minute"
            type="number"
            min={0}
            max={59}
            value={current().minute}
            onInput={(e) => {
              const minute = Number(e.currentTarget.value);
              if (Number.isInteger(minute) && minute >= 0 && minute <= 59) props.onChange(hourlySchedule(minute));
            }}
          />
        )}
      </Show>

      <Show when={atTime()}>
        {(current) => (
          <div class="halves">
            <Show when={current().mode === "weekly"}>
              <Select
                label="Day"
                value={String(current().mode === "weekly" ? (current() as { day: number }).day : 1)}
                options={DAYS.map((label, index) => ({ value: String(index), label }))}
                onPick={(day) => {
                  const picked = current();
                  if (picked.mode === "weekly") props.onChange(weeklySchedule(Number(day), picked.hour, picked.minute));
                }}
              />
            </Show>
            <Input
              label="At"
              type="time"
              value={clock(current().hour, current().minute)}
              onInput={(e) => writeTime(e.currentTarget.value, current())}
              onChange={(e) => writeTime(e.currentTarget.value, current())}
            />
          </div>
        )}
      </Show>

      <Input
        label="Cron expression"
        class="code"
        data-testid="schedule-cron"
        required
        spellcheck={false}
        placeholder="0 3 * * * or @every 15m"
        hint={summary() || "Pick a repeat above, or type a 5-field cron expression or descriptor such as @every 30m."}
        value={props.value}
        onInput={(e) => props.onChange(e.currentTarget.value)}
      />
    </div>
  );
}

import type { I18nMessage } from "../../src/core/i18n-key.ts";
import type { AlgoResult, StepEvent } from "../../src/algorithms/types.ts";
import en from "../../src/i18n/en.json" with { type: "json" };

export interface Run {
  readonly events: readonly StepEvent[];
  readonly result: AlgoResult;
}

/** Runs a generator to the end, as the worker does (D3). */
export function collect(generator: Generator<StepEvent, AlgoResult>): Run {
  const events: StepEvent[] = [];
  for (;;) {
    const next = generator.next();
    if (next.done === true) return { events, result: next.value };
    events.push(next.value);
  }
}

/** All events of one type, in order. */
export const eventsOf = <T extends StepEvent["t"]>(
  { events }: Run,
  type: T,
): Extract<StepEvent, { t: T }>[] =>
  events.filter(
    (event): event is Extract<StepEvent, { t: T }> => event.t === type,
  );

/** The English text of a key, or undefined when en.json does not have it. */
export function englishOf(key: string): string | undefined {
  let found: unknown = en;
  for (const part of key.split(".")) {
    found =
      typeof found === "object" && found !== null
        ? new Map<string, unknown>(Object.entries(found)).get(part)
        : undefined;
  }
  return typeof found === "string" ? found : undefined;
}

/** What is wrong with a message: an unknown key, or arguments that the text does not use. */
export function messageProblem({ msg, args = {} }: I18nMessage): string | null {
  const text = englishOf(msg);
  if (text === undefined) return `${msg} is not in en.json`;
  const used = new Set([...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]));
  const given = Object.keys(args);
  return given.length === used.size && given.every((name) => used.has(name))
    ? null
    : `${msg} uses ${[...used].join()} but gets ${given.join()}`;
}

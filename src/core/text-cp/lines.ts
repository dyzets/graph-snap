import type { I18nMessage } from "../i18n-key.ts";
import { MAX_NODES } from "../limits.ts";

/** A problem on one line of the text box. Lines count from 1. */
export interface Diagnostic extends I18nMessage {
  readonly line: number;
  readonly severity: "error" | "warning";
}

/** A node line (1 number) or an edge line (2 or 3 numbers); see spec 3.1. */
export interface DataLine {
  readonly line: number;
  readonly values:
    | readonly [u: number]
    | readonly [u: number, v: number]
    | readonly [u: number, v: number, w: number];
}

/** A data line before it is known whether its nodes are numbers or names. */
export interface RawLine {
  readonly line: number;
  readonly tokens: readonly string[];
}

export interface TextLines {
  /** The lines that can be read, in order. */
  readonly data: readonly DataLine[];
  /** Line number of the first data line, even if it cannot be read. */
  readonly firstLine: number | undefined;
  readonly errors: readonly Diagnostic[];
}

// Stricter than Number(), which also takes "0x10", "Infinity" and "".
const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

/** Reads one number the way the text box does, or undefined when it is not one. */
export function parseNumber(token: string): number | undefined {
  // Adding 0 turns -0 into 0, so "-0" cannot become a strange node or weight.
  const value = NUMBER.test(token) ? Number(token) + 0 : Number.NaN;
  return Number.isFinite(value) ? value : undefined;
}

const MAX_TOKEN_SHOWN = 20;

export const textCpError = (
  line: number,
  code: string,
  args?: I18nMessage["args"],
): Diagnostic => ({
  line,
  severity: "error",
  msg: `textCp.error.${code}`,
  ...(args === undefined ? {} : { args }),
});

export const tooManyNodes = (line: number, count: number): Diagnostic =>
  textCpError(line, "tooManyNodes", { count, max: MAX_NODES });

export const shortToken = (token: string): string =>
  token.length > MAX_TOKEN_SHOWN
    ? `${token.slice(0, MAX_TOKEN_SHOWN)}…`
    : token;

/** Splits the text into data lines; blank lines and comments are dropped. */
export function splitLines(text: string): RawLine[] {
  const lines: RawLine[] = [];
  for (const [index, raw] of text.split(/\r\n|\r|\n/).entries()) {
    const line = index + 1;
    const content = raw.trim();
    if (content === "" || content.startsWith("#") || content.startsWith("//")) {
      continue;
    }
    lines.push({ line, tokens: content.split(/\s+/) });
  }
  return lines;
}

/** Reads lines whose nodes are numbers. */
export function readLines(lines: readonly RawLine[]): TextLines {
  const data: DataLine[] = [];
  const errors: Diagnostic[] = [];
  for (const { line, tokens } of lines) {
    const read = readLine(line, tokens);
    if ("values" in read) data.push(read);
    else errors.push(read);
  }
  return { data, firstLine: lines[0]?.line, errors };
}

function readLine(
  line: number,
  tokens: readonly string[],
): DataLine | Diagnostic {
  const numbers: number[] = [];
  for (const token of tokens) {
    const value = parseNumber(token);
    if (value === undefined) {
      return textCpError(line, "notANumber", { token: shortToken(token) });
    }
    numbers.push(value);
  }

  const [u, v, w] = numbers;
  if (u === undefined || numbers.length > 3) {
    return textCpError(line, "tooManyColumns", { actual: numbers.length });
  }
  for (const node of v === undefined ? [u] : [u, v]) {
    if (node < 0) return textCpError(line, "negativeNode", { node });
    if (!Number.isInteger(node)) {
      return textCpError(line, "fractionalNode", { node });
    }
  }
  if (v === undefined) return { line, values: [u] };
  return { line, values: w === undefined ? [u, v] : [u, v, w] };
}

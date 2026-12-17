import LZString from "lz-string";
import type { EditorState } from "../core/graph.ts";
import {
  decodeGraphJSON,
  encodeGraphJSON,
  type GraphJSON,
} from "../core/graph-json.ts";
import type { I18nMessage } from "../core/i18n-key.ts";

// The graph travels after the "#", which browsers do not send to the server (spec 7.2).

/** Some chat apps cut longer links. */
export const MAX_LINK_LENGTH = 8_000;

const PREFIX = "#g=";

export interface ShareLink {
  readonly url: string;
  /** Node positions were left out to make the link shorter. */
  readonly withoutPositions: boolean;
  /** Longer than MAX_LINK_LENGTH even so (D9). */
  readonly tooLong: boolean;
}

/**
 * The graph as links carry it. Positions are rounded to whole units, which nobody can see:
 * the decimals of the layout would make up most of the link.
 */
function linkJSON(state: EditorState): GraphJSON {
  const json = encodeGraphJSON(state);
  if (json.pos === undefined) return json;
  // Adding 0 turns -0, which JSON writes as 0, into 0.
  const round = (x: number) => Math.round(x) + 0;
  return {
    ...json,
    pos: json.pos.map((p) => p && [round(p[0]), round(p[1]), p[2]]),
  };
}

const withoutPositions = ({ graph }: EditorState): EditorState => ({
  graph,
  layout: new Map(),
});

/** `page` is the address of the app, without a hash. */
export function createShareLink(state: EditorState, page: string): ShareLink {
  const urlOf = (shared: EditorState): string =>
    page +
    PREFIX +
    LZString.compressToEncodedURIComponent(JSON.stringify(linkJSON(shared)));

  const url = urlOf(state);
  if (url.length <= MAX_LINK_LENGTH || state.layout.size === 0) {
    return {
      url,
      withoutPositions: false,
      tooLong: url.length > MAX_LINK_LENGTH,
    };
  }
  const shorter = urlOf(withoutPositions(state));
  return {
    url: shorter,
    withoutPositions: true,
    tooLong: shorter.length > MAX_LINK_LENGTH,
  };
}

export type LinkResult =
  /** The address has no graph in it. */
  | { readonly kind: "none" }
  | { readonly kind: "loaded"; readonly state: EditorState }
  | { readonly kind: "invalid"; readonly reason: I18nMessage };

/** Reads the hash of an address. Never throws: anyone can write a link. */
export function readShareLink(hash: string): LinkResult {
  if (!hash.startsWith(PREFIX)) return { kind: "none" };
  let value: unknown;
  try {
    // Gives an empty text or null for data it cannot read, whatever its types say.
    value = JSON.parse(
      LZString.decompressFromEncodedURIComponent(hash.slice(PREFIX.length)) ||
        "",
    );
  } catch {
    // Cut off on the way, most likely: the end is missing.
    return { kind: "invalid", reason: { msg: "share.error.unreadable" } };
  }
  const result = decodeGraphJSON(value);
  return result.ok
    ? { kind: "loaded", state: result.state }
    : { kind: "invalid", reason: result.error };
}

/**
 * Whether opening a link would change nothing. A link without positions says nothing about
 * them, so then only the graphs count.
 */
export function isSameAsLink(current: EditorState, link: EditorState): boolean {
  const known = link.layout.size === 0 ? withoutPositions(current) : current;
  return JSON.stringify(linkJSON(known)) === JSON.stringify(linkJSON(link));
}

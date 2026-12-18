import type { EdgeId, Graph, Layout, NodeId } from "../core/graph.ts";
import type { I18nKey, I18nMessage } from "../core/i18n-key.ts";

// The importer interface of spec 7.4: every source of a graph through the "Import from…"
// menu implements it, including the image importer to come.

export type ImportKind = "text" | "image" | "file";

export type ImportInput =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "image"; readonly image: ImageBitmap }
  | { readonly kind: "file"; readonly file: File };

export interface ImportWarning extends I18nMessage {
  readonly target?: {
    readonly node?: NodeId;
    readonly edge?: EdgeId;
    /** Of the text read, counted from 1. */
    readonly line?: number;
  };
}

export interface ImportResult {
  /** Passes validateGraph (spec 6.1). */
  readonly graph: Graph;
  /** Present when the source gives node positions (JSON, image). */
  readonly layout?: Layout;
  /** 0..1 per node or edge; a missing entry means certain. */
  readonly confidence?: {
    readonly nodes?: ReadonlyMap<NodeId, number>;
    readonly edges?: ReadonlyMap<EdgeId, number>;
  };
  readonly warnings: readonly ImportWarning[];
  /** The original image, drawn faded behind the graph on confirm. */
  readonly background?: ImageBitmap;
}

export interface GraphImporter {
  readonly id: string;
  readonly name: I18nKey;
  readonly accepts: readonly ImportKind[];
  /** Loads heavy resources (a model) ahead of the first import. */
  load?(): Promise<void>;
  /**
   * Rejects with ImportError when the input gives no graph, and with the signal's
   * AbortError when cancelled (D52). Called only with a kind it accepts.
   */
  import(
    input: ImportInput,
    signal: AbortSignal,
    onProgress?: (fraction: number) => void,
  ): Promise<ImportResult>;
}

/** What the menu needs, without loading the importer (D52). */
export interface ImporterEntry {
  readonly id: string;
  readonly name: I18nKey;
  readonly accepts: readonly ImportKind[];
  /** `() => import(...)` for a heavy importer, so it loads only when picked. */
  readonly get: () => Promise<GraphImporter>;
}

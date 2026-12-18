// Build-time settings read through import.meta.env.

interface ImportMetaEnv {
  /** The GoatCounter site code; analytics is off when it is empty (D28, D58). */
  readonly VITE_GOATCOUNTER_CODE?: string;
}

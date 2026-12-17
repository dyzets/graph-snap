/** The name of the key that goes with Z for undo on this computer. */
export const MOD_KEY = /Mac|iPhone|iPad/.test(navigator.platform)
  ? "⌘"
  : "Ctrl";

/** A light and a dark color of each hue, for nodes, edges and drawings (D66). */
export const HUES = [
  { name: "amber", light: "#F8D170", dark: "#997400" },
  { name: "yellow", light: "#F8F872", dark: "#858501" },
  { name: "lime", light: "#C4F875", dark: "#528F00" },
  { name: "green", light: "#7FF96D", dark: "#148F01" },
  { name: "mint", light: "#6EF8B4", dark: "#008F48" },
  { name: "aqua", light: "#74F8F7", dark: "#008F75" },
  { name: "sky", light: "#72CAF7", dark: "#00728F" },
  { name: "azure", light: "#70A6F8", dark: "#005099" },
  { name: "cobalt", light: "#728DF8", dark: "#01299F" },
  { name: "blue", light: "#6983F7", dark: "#0006AD" },
  { name: "indigo", light: "#8472F8", dark: "#3B00A9" },
  { name: "violet", light: "#A979F7", dark: "#4100AD" },
  { name: "purple", light: "#C177F8", dark: "#6200A9" },
  { name: "magenta", light: "#F876F9", dark: "#990099" },
  { name: "rose", light: "#F76E87", dark: "#99001C" },
  { name: "red", light: "#F76969", dark: "#990001" },
  { name: "orange", light: "#F7A26E", dark: "#993A00" },
  { name: "apricot", light: "#F7B172", dark: "#994701" },
  { name: "gold", light: "#F7C56E", dark: "#9E6400" },
] as const;

export const SHADES = ["light", "dark"] as const;

export const isInPalette = (color: string): boolean =>
  HUES.some(({ light, dark }) => light === color || dark === color);

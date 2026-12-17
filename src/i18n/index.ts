import i18next from "i18next";
import en from "./en.json";

export const defaultNS = "translation";

export const resources = {
  en: { translation: en },
} as const;

// Declaring resources makes t() accept only keys that exist in en.json, so a typo is a tsc error.
declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: typeof defaultNS;
    resources: (typeof resources)["en"];
  }
}

// Initialize synchronously: resources are bundled, so the first render already has text.
await i18next.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS,
  resources,
  initAsync: false,
  interpolation: { escapeValue: false },
});

export const t = i18next.t.bind(i18next);
export { i18next };

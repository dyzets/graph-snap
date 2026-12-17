// core/ cannot import src/i18n/ (it must stay free of app code), so it cannot see the keys
// in en.json. Keys are plain strings here; tests check that every key core emits exists
// in en.json, and ui/ narrows them before calling t().
export type I18nKey = string;

/** A message for the user, translated by ui/ with t(msg, args). */
export interface I18nMessage {
  readonly msg: I18nKey;
  readonly args?: Readonly<Record<string, string | number>>;
}

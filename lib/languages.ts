/** Languages people can pick (profiles.language). Names in their own language, so everyone finds theirs. */
export const LANGUAGES = {
  de: "Deutsch",
  en: "English",
  tr: "Türkçe",
  pl: "Polski",
  uk: "Українська",
  ru: "Русский",
  ar: "العربية",
  es: "Español",
  fr: "Français",
  it: "Italiano",
} as const;
export type Language = keyof typeof LANGUAGES;
export const LANGUAGE_CODES = Object.keys(LANGUAGES) as Language[];

/** English names for the model prompt. */
export const LANGUAGE_NAMES_EN: Record<Language, string> = {
  de: "German",
  en: "English",
  tr: "Turkish",
  pl: "Polish",
  uk: "Ukrainian",
  ru: "Russian",
  ar: "Arabic",
  es: "Spanish",
  fr: "French",
  it: "Italian",
};

export const RTL_LANGUAGES: Language[] = ["ar"];

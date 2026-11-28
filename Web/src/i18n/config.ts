export const SUPPORTED_LANGUAGES = ["en", "ru"] as const;

export type Language = (typeof SUPPORTED_LANGUAGES)[number];

// Change this value when the product's default language changes.
export const DEFAULT_LANGUAGE: Language = "en";

export const LANGUAGE_STORAGE_KEY = "postal-service.language";

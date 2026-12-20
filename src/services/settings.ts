const keys = {
  microphoneReady: "microphoneReady",
  permissionSetupComplete: "permissionSetupComplete",
  shortcut: "dictationShortcut",
  overlayX: "lastOverlayAnchorX",
  overlayY: "lastOverlayAnchorY",
  speechEngine: "speechEngine",
  canaryDefaultApplied: "canaryDefaultAppliedV1",
  dictationLanguage: "dictationLanguage",
  livePreview: "livePreview",
} as const;

export type SpeechEngine = "whisper" | "canary" | "parakeet";
export type DictationLanguage = "en" | "de" | "fr" | "es";
/** "auto" means the engine detects the spoken language itself. */
export type TranscriptionLanguage = DictationLanguage | "auto";

/** Display names and download sizes for each speech engine. */
export const speechEngines: Readonly<Record<SpeechEngine, { short: string; full: string; size: string }>> = {
  canary: { short: "Canary Flash", full: "Canary 180M Flash", size: "214 MB" },
  parakeet: { short: "Parakeet", full: "Parakeet TDT 0.6B v3", size: "670 MB" },
  whisper: { short: "Whisper", full: "Whisper small.en", size: "466 MB" },
};

export function isSpeechEngine(value: unknown): value is SpeechEngine {
  return typeof value === "string" && Object.hasOwn(speechEngines, value);
}

/** Languages Parakeet TDT 0.6B v3 recognises. It detects which one is spoken. */
export const parakeetLanguages = [
  "Bulgarian", "Croatian", "Czech", "Danish", "Dutch", "English", "Estonian", "Finnish", "French",
  "German", "Greek", "Hungarian", "Italian", "Latvian", "Lithuanian", "Maltese", "Polish",
  "Portuguese", "Romanian", "Russian", "Slovak", "Slovenian", "Spanish", "Swedish", "Ukrainian",
] as const;

export const dictationLanguages: ReadonlyArray<{ code: DictationLanguage; label: string }> = [
  { code: "en", label: "English" },
  { code: "de", label: "German" },
  { code: "fr", label: "French" },
  { code: "es", label: "Spanish" },
];

export function isDictationLanguage(value: unknown): value is DictationLanguage {
  return dictationLanguages.some((language) => language.code === value);
}

/**
 * Whisper small.en only understands English and Parakeet detects the language
 * on its own, so only Canary uses the chosen language.
 */
export function languageForEngine(engine: SpeechEngine, language: DictationLanguage): TranscriptionLanguage {
  if (engine === "canary") return language;
  return engine === "parakeet" ? "auto" : "en";
}

/** Live preview re-transcribes while recording, so it needs a fast engine: Canary or Parakeet. */
export function livePreviewAvailable(engine: SpeechEngine) {
  return engine === "canary" || engine === "parakeet";
}

export const settings = {
  get shortcut() { return localStorage.getItem(keys.shortcut) || "CommandOrControl+Shift+Space"; },
  set shortcut(value: string) { localStorage.setItem(keys.shortcut, value); },
  get speechEngine(): SpeechEngine {
    const value = localStorage.getItem(keys.speechEngine);
    return isSpeechEngine(value) ? value : "canary";
  },
  set speechEngine(value: SpeechEngine) { localStorage.setItem(keys.speechEngine, value); },
  get dictationLanguage(): DictationLanguage {
    const value = localStorage.getItem(keys.dictationLanguage);
    return isDictationLanguage(value) ? value : "en";
  },
  set dictationLanguage(value: DictationLanguage) {
    if (isDictationLanguage(value)) localStorage.setItem(keys.dictationLanguage, value);
  },
  /** Show words in the listening bar while recording. On unless turned off. */
  get livePreview() { return localStorage.getItem(keys.livePreview) !== "false"; },
  set livePreview(value: boolean) { localStorage.setItem(keys.livePreview, String(value)); },
  get canaryDefaultApplied() { return localStorage.getItem(keys.canaryDefaultApplied) === "true"; },
  set canaryDefaultApplied(value: boolean) { localStorage.setItem(keys.canaryDefaultApplied, String(value)); },
  get microphoneReady() { return localStorage.getItem(keys.microphoneReady) === "true"; },
  set microphoneReady(value: boolean) {
    if (value) localStorage.setItem(keys.microphoneReady, "true");
    else localStorage.removeItem(keys.microphoneReady);
  },
  get permissionSetupComplete() { return localStorage.getItem(keys.permissionSetupComplete) === "true"; },
  set permissionSetupComplete(value: boolean) {
    if (value) localStorage.setItem(keys.permissionSetupComplete, "true");
    else localStorage.removeItem(keys.permissionSetupComplete);
  },
  get overlayAnchor() {
    return {
      x: Number(localStorage.getItem(keys.overlayX)) || 0,
      y: Number(localStorage.getItem(keys.overlayY)) || 0,
    };
  },
  set overlayAnchor(value: { x: number; y: number }) {
    localStorage.setItem(keys.overlayX, String(value.x));
    localStorage.setItem(keys.overlayY, String(value.y));
  },
};

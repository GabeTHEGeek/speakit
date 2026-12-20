import { invoke } from "@tauri-apps/api/core";
import { emitTo } from "@tauri-apps/api/event";
import type { ActiveTarget, DiagnosticReport, PasteResult } from "../types";
import type { SpeechEngine, TranscriptionLanguage } from "../services/settings";

export function errorDetails(error: unknown) {
  if (error instanceof DOMException) return `${error.name}: ${error.message}`;
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}

export function logEvent(event: string, details = "") {
  void invoke("log_event", { event, details }).catch(() => undefined);
}

export const native = {
  accessibilityReady: () => invoke<boolean>("accessibility_ready"),
  appInstallLocation: () => invoke<string>("app_install_location"),
  diagnostics: (engine: SpeechEngine) => invoke<DiagnosticReport>("diagnostics", { engine }),
  downloadModel: () => invoke("download_model"),
  downloadCanaryModel: () => invoke("download_canary_model"),
  downloadParakeetModel: () => invoke("download_parakeet_model"),
  frontmostTarget: () => invoke<ActiveTarget>("frontmost_target"),
  hideOverlay: () => invoke("hide_overlay"),
  mainWindowTarget: () => invoke<ActiveTarget>("main_window_target"),
  modelReady: () => invoke<boolean>("model_ready"),
  canaryReady: () => invoke<boolean>("canary_ready"),
  parakeetReady: () => invoke<boolean>("parakeet_ready"),
  pasteText: (text: string, appName: string, targetPid: number) =>
    invoke<PasteResult>("paste_text", { text, appName, targetPid }),
  playActivationSound: () => invoke("play_activation_sound"),
  playStopSound: () => invoke("play_stop_sound"),
  prepareModel: () => invoke("prepare_model"),
  prepareCanaryModel: () => invoke("prepare_canary_model"),
  prepareParakeetModel: () => invoke("prepare_parakeet_model"),
  requestAccessibilityPermission: () => invoke("request_accessibility_permission"),
  showOverlay: (anchorX: number, anchorY: number) => invoke("show_overlay", { anchorX, anchorY }),
  transcribe: (samples: Float32Array, engine: SpeechEngine, language: TranscriptionLanguage) =>
    invoke<string>("transcribe", { samples: Array.from(samples), engine, language }),
  // Raw bytes instead of a JSON number array: far less to encode and parse on
  // every preview pass. Float32Array is little-endian on Apple Silicon.
  transcribePreview: (samples: Float32Array, engine: SpeechEngine, language: TranscriptionLanguage) =>
    invoke<string | null>(
      "transcribe_preview",
      new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength),
      { headers: { "speakit-engine": engine, "speakit-language": language } },
    ),
  showPreviewText: (text: string) => emitTo("overlay", "overlay-transcript", text),
  wakeAudioHost: () => invoke<boolean>("wake_audio_host"),
  releaseAudioHost: (targetPid: number) => invoke("release_audio_host", { targetPid }),
};

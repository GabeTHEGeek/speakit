import { listen } from "@tauri-apps/api/event";
import { DictationFlow } from "./features/dictation/dictationFlow";
import { errorDetails, logEvent, native } from "./platform/native";
import { AudioRecorder, requestMicrophoneStream } from "./services/audioRecorder";
import { GlobalHotkeys, shortcutFromEvent, shortcutLabel } from "./services/globalHotkeys";
import { settings, speechEngines } from "./services/settings";
import type { SpeechEngine } from "./services/settings";
import { renderMainView } from "./ui/mainView";
import { createHistoryStore } from "./features/history/historyStore";
import { renderHistory } from "./ui/historyView";
import { setupNavigation } from "./ui/navigation";
import { setupLanguagePicker } from "./ui/languagePicker";
import { setupLivePreviewToggle } from "./ui/livePreviewToggle";

export function startMainApp(iconUrl: string) {
  const view = renderMainView(iconUrl);
  const recorder = new AudioRecorder();
  let shortcut = settings.shortcut;
  let speechEngine: SpeechEngine = settings.speechEngine;
  if (!settings.canaryDefaultApplied) {
    speechEngine = "canary";
    settings.speechEngine = speechEngine;
    settings.canaryDefaultApplied = true;
  }
  let captureShortcut = false;
  let microphoneReady = settings.microphoneReady;
  let accessibilityReady = false;
  let modelIsReady = false;
  const installed: Record<SpeechEngine, boolean> = { canary: false, parakeet: false, whisper: false };
  const engineOrder: SpeechEngine[] = ["canary", "parakeet", "whisper"];
  const engineCommands: Record<SpeechEngine, { ready: () => Promise<boolean>; download: () => Promise<unknown>; prepare: () => Promise<unknown> }> = {
    canary: { ready: native.canaryReady, download: native.downloadCanaryModel, prepare: native.prepareCanaryModel },
    parakeet: { ready: native.parakeetReady, download: native.downloadParakeetModel, prepare: native.prepareParakeetModel },
    whisper: { ready: native.modelReady, download: native.downloadModel, prepare: native.prepareModel },
  };
  const engineControls = {
    canary: { card: view.canaryCard, state: view.canaryState, select: view.selectCanary, download: view.downloadCanary },
    parakeet: { card: view.parakeetCard, state: view.parakeetState, select: view.selectParakeet, download: view.downloadParakeet },
    whisper: { card: view.whisperCard, state: view.whisperState, select: view.selectWhisper, download: view.downloadWhisper },
  };
  const readyLabel = (engine: SpeechEngine) => engine === "canary" ? "Canary Flash (experimental)" : speechEngines[engine].full;

  let dictation: DictationFlow;
  const hotkeys = new GlobalHotkeys(shortcut, () => void dictation.start(true), () => void dictation.stop());
  const history = createHistoryStore(localStorage);
  const showHistoryError = (message: string) => { view.statusLabel.textContent = message; };
  const refreshHistory = () => {
    renderHistory(view.recentHistory, history, showHistoryError, refreshHistory, 1);
    renderHistory(view.history, history, showHistoryError, refreshHistory);
  };
  setupNavigation(view, refreshHistory);
  setupLanguagePicker(view, settings, logEvent);
  setupLivePreviewToggle(view, settings, logEvent);
  dictation = new DictationFlow(view, recorder, () => shortcut, () => hotkeys.isHeld, () => speechEngine, (text) => {
    history.add(text);
    refreshHistory();
  });
  refreshHistory();
  dictation.attachManualControls();

  function renderModels() {
    for (const engine of engineOrder) {
      const selected = engine === speechEngine;
      const controls = engineControls[engine];
      controls.card.classList.toggle("selected", selected);
      controls.state.textContent = installed[engine] ? "Installed" : "Not installed";
      controls.select.textContent = selected ? "Selected" : `Use ${speechEngines[engine].short}`;
      controls.select.disabled = selected;
      controls.select.classList.toggle("primary", !selected);
      controls.download.classList.toggle("hidden", installed[engine]);
      controls.download.disabled = false;
      controls.download.textContent = `Download · ${speechEngines[engine].size}`;
    }
  }

  function configureModelSetup(engine: SpeechEngine) {
    const { short, full, size } = speechEngines[engine];
    view.modelSetupCopy.textContent = engine === "canary"
      ? `SpeakIt uses Canary Flash by default. Its free model is about ${size} and stays entirely on this Mac.`
      : `${full} is about ${size} and stays entirely on this Mac.`;
    view.downloadProgress.style.width = "0";
    view.downloadLabel.textContent = "Ready to download";
    view.downloadModelButton.textContent = `Download ${short}`;
    view.downloadModelButton.disabled = false;
    view.modelSetup.classList.remove("hidden");
  }

  async function selectEngine(next: SpeechEngine) {
    if (!dictation.isReady) return;
    speechEngine = next;
    settings.speechEngine = next;
    modelIsReady = installed[next];
    dictation.setModelReady(modelIsReady);
    renderModels();
    if (!modelIsReady) {
      configureModelSetup(next);
      dictation.setStatus("error", `Download ${speechEngines[next].short} before dictating`);
      window.setTimeout(() => dictation.setStatus("ready", "Focus a text box, then hold the shortcut"), 2200);
      return;
    }
    view.modelSetup.classList.add("hidden");
    view.modelState.textContent = `Preparing ${speechEngines[next].full}…`;
    try {
      await engineCommands[next].prepare();
      if (!hotkeys.isRegistered) await hotkeys.bind(shortcut);
      view.modelState.textContent = `${readyLabel(next)} ready`;
      dictation.setStatus("ready", `${speechEngines[next].short} selected`);
    } catch (error) {
      modelIsReady = false;
      dictation.setModelReady(false);
      dictation.setStatus("error", `Could not prepare ${next}: ${String(error)}`);
    }
  }

  const progressEvents: Record<SpeechEngine, string> = {
    canary: "canary-download-progress",
    parakeet: "parakeet-download-progress",
    whisper: "model-download-progress",
  };
  for (const engine of engineOrder) {
    engineControls[engine].select.addEventListener("click", () => void selectEngine(engine));
    engineControls[engine].download.addEventListener("click", () => void installEngine(engine));
    void listen<number>(progressEvents[engine], (event) => {
      const percent = Math.round(Math.max(0, Math.min(100, event.payload)));
      view.downloadProgress.style.width = `${percent}%`;
      view.downloadLabel.textContent = `Downloading… ${percent}%`;
      engineControls[engine].download.textContent = `Downloading… ${percent}%`;
    });
  }

  async function installEngine(engine: SpeechEngine) {
    speechEngine = engine;
    settings.speechEngine = engine;
    renderModels();
    const action = engineControls[engine].download;
    action.disabled = true;
    action.textContent = "Starting…";
    view.downloadModelButton.disabled = true;
    view.downloadModelButton.textContent = "Downloading…";
    try {
      await engineCommands[engine].download();
      action.textContent = "Preparing…";
      view.downloadLabel.textContent = "Preparing speech model…";
      await engineCommands[engine].prepare();
      installed[engine] = true;
      modelIsReady = true;
      dictation.setModelReady(true);
      if (!hotkeys.isRegistered) await hotkeys.bind(shortcut);
      renderModels();
      view.downloadProgress.style.width = "100%";
      view.downloadLabel.textContent = "Download complete";
      view.modelState.textContent = `${speechEngines[engine].full} ready`;
      dictation.setStatus("ready", `${speechEngines[engine].short} is ready`);
      window.setTimeout(() => view.modelSetup.classList.add("hidden"), 450);
    } catch (error) {
      action.disabled = false;
      action.textContent = "Try again";
      view.downloadModelButton.disabled = false;
      view.downloadModelButton.textContent = "Try download again";
      view.downloadLabel.textContent = `Download failed: ${String(error)}`;
      dictation.setStatus("error", `Model setup failed: ${String(error)}`);
    }
  }


  function renderShortcut() {
    const parts = shortcutLabel(shortcut).split(" ");
    view.shortcutDisplay.innerHTML = `${parts.map((part) => `<kbd>${part}</kbd>`).join("")}<span>Hold anywhere</span>`;
    view.shortcutEditor.textContent = shortcutLabel(shortcut);
  }

  function updatePermissionSetup() {
    view.micCheck.textContent = microphoneReady ? "✓ Ready" : "Enable";
    view.accessCheck.textContent = accessibilityReady ? "✓ Ready" : "Enable";
    view.micCheck.classList.toggle("granted", microphoneReady);
    view.accessCheck.classList.toggle("granted", accessibilityReady);
    view.finishSetup.disabled = !(microphoneReady && accessibilityReady);
    view.finishSetup.textContent = accessibilityReady ? "Finish setup" : "Enable Accessibility to continue";
  }

  async function ensureShortcutRegistration(reason: string) {
    try {
      await hotkeys.ensure(reason, modelIsReady && !captureShortcut);
    } catch {
      if (dictation.isReady) dictation.setStatus("error", "Shortcut unavailable — quit other SpeakIt copies and reopen");
    }
  }

  window.addEventListener("focus", () => void ensureShortcutRegistration("window.focus"));
  window.addEventListener("blur", () => window.setTimeout(() => void ensureShortcutRegistration("window.blur"), 150));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void ensureShortcutRegistration("document.visible");
  });
  window.setInterval(() => void ensureShortcutRegistration("watchdog"), 5_000);

  view.shortcutEditor.addEventListener("click", () => {
    captureShortcut = true;
    view.shortcutEditor.classList.add("capturing");
    view.shortcutEditor.textContent = "Hold modifiers…";
    view.shortcutEditor.focus();
  });
  view.shortcutEditor.addEventListener("blur", () => {
    captureShortcut = false;
    view.shortcutEditor.classList.remove("capturing");
    renderShortcut();
  });
  document.addEventListener("keydown", async (event) => {
    if (!captureShortcut) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      const next = shortcutFromEvent(event);
      if (!next) {
        const held = [event.metaKey && "⌘", event.ctrlKey && "⌃", event.altKey && "⌥", event.shiftKey && "⇧"].filter(Boolean).join(" ");
        view.shortcutEditor.textContent = held || "Hold modifiers…";
        return;
      }
      const previous = shortcut;
      await hotkeys.bind(next, previous);
      shortcut = next;
      settings.shortcut = shortcut;
      captureShortcut = false;
      view.shortcutEditor.classList.remove("capturing");
      view.shortcutEditor.blur();
      renderShortcut();
      dictation.setStatus("ready", `Shortcut changed to ${shortcutLabel(shortcut)}`);
    } catch (error) {
      dictation.setStatus("error", String(error));
      renderShortcut();
    }
  }, true);

  view.enableMic.addEventListener("click", async () => {
    try {
      view.enableMic.disabled = true;
      view.micCheck.textContent = "Waiting…";
      const stream = await requestMicrophoneStream();
      stream.getTracks().forEach((track) => { track.enabled = false; });
      recorder.setPreparedStream(stream);
      microphoneReady = true;
      settings.microphoneReady = true;
      logEvent("permission.microphone.granted", stream.getAudioTracks()[0]?.label || "audio track");
    } catch (error) {
      microphoneReady = false;
      settings.microphoneReady = false;
      logEvent("permission.microphone.failed", errorDetails(error));
      view.micCheck.textContent = "Try again";
    } finally {
      view.enableMic.disabled = false;
      updatePermissionSetup();
    }
  });

  view.enableAccess.addEventListener("click", async () => {
    view.accessCheck.textContent = "Open Settings…";
    await native.requestAccessibilityPermission();
  });
  view.finishSetup.addEventListener("click", () => {
    settings.permissionSetupComplete = true;
    view.permissionSetup.classList.add("hidden");
  });

  view.downloadModelButton.addEventListener("click", () => void installEngine(speechEngine));

  async function refreshAccessibility() {
    accessibilityReady = await native.accessibilityReady().catch(() => false);
    updatePermissionSetup();
  }

  view.runDiagnosticsButton.addEventListener("click", async () => {
    view.runDiagnosticsButton.disabled = true;
    view.diagnosticOutput.classList.remove("hidden");
    view.diagnosticOutput.textContent = "Testing microphone input…";
    logEvent("diagnostics.started");
    let micResult = "FAILED";
    let micPeak = 0;
    let micLabel = "unknown";
    try {
      const signal = await recorder.testSignal();
      micLabel = signal.label;
      micPeak = signal.peak;
      micResult = micPeak > 0.0001 ? "PASS — audio signal detected" : "WARNING — microphone is available, but the room was quiet during this test";
      logEvent("diagnostics.microphone", `${micResult} peak=${micPeak.toFixed(5)} label=${micLabel}`);
    } catch (error) {
      micResult = `FAILED — ${errorDetails(error)}`;
      logEvent("diagnostics.microphone.failed", errorDetails(error));
    }
    const report = await native.diagnostics(speechEngine);
    view.diagnosticOutput.textContent = [
      `SpeakIt ${report.version}`,
      `Microphone: ${micResult}`,
      `Microphone device: ${micLabel}`,
      `Microphone peak: ${micPeak.toFixed(5)}`,
      `Accessibility: ${report.accessibilityReady ? "PASS" : "FAILED"}`,
      `Speech model: ${speechEngines[speechEngine].full} — ${report.modelReady ? `PASS (${report.modelSizeMb.toFixed(1)} MB)` : "FAILED"}`,
      `Installation: ${report.installLocation}`,
      `Executable: ${report.executablePath}`,
      `Log: ${report.logPath}`,
      "",
      "Recent events:",
      report.recentLog || "No events logged yet.",
    ].join("\n");
    view.runDiagnosticsButton.disabled = false;
  });
  view.copyDiagnosticsButton.addEventListener("click", async () => {
    await navigator.clipboard.writeText(view.diagnosticOutput.textContent || "Run the system check first.");
    view.copyDiagnosticsButton.textContent = "Copied";
    window.setTimeout(() => { view.copyDiagnosticsButton.textContent = "Copy"; }, 1200);
  });

  async function setupPermissions() {
    await refreshAccessibility();
    if (!accessibilityReady) void native.requestAccessibilityPermission();
    try {
      const stream = await requestMicrophoneStream();
      stream.getTracks().forEach((track) => { track.enabled = false; });
      recorder.setPreparedStream(stream);
      microphoneReady = true;
      settings.microphoneReady = true;
      logEvent("permission.microphone.startup.granted", stream.getAudioTracks()[0]?.label || "audio track");
    } catch (error) {
      microphoneReady = false;
      settings.microphoneReady = false;
      logEvent("permission.microphone.startup.failed", errorDetails(error));
    }
    updatePermissionSetup();
    const installLocation = await native.appInstallLocation().catch(() => "unknown");
    if (installLocation === "disk-image") {
      view.installWarning.textContent = "You are running SpeakIt from the installer. Drag SpeakIt into Applications, quit this copy, and open the Applications copy so macOS grants permission to the correct app.";
      view.installWarning.classList.remove("hidden");
    }
    if (settings.permissionSetupComplete && microphoneReady && accessibilityReady) view.permissionSetup.classList.add("hidden");
    window.setInterval(() => void refreshAccessibility(), 1_200);
  }

  async function prepareSpeechModel() {
    const started = performance.now();
    try {
      view.modelState.textContent = "Checking speech model…";
      const ready = await Promise.all(engineOrder.map((engine) =>
        engine === "whisper" ? engineCommands[engine].ready() : engineCommands[engine].ready().catch(() => false)));
      engineOrder.forEach((engine, index) => { installed[engine] = ready[index]; });
      modelIsReady = installed[speechEngine];
      dictation.setModelReady(modelIsReady);
      renderModels();
      if (modelIsReady) {
        view.modelSetup.classList.add("hidden");
        view.modelState.textContent = `Preparing ${speechEngines[speechEngine].full}…`;
        await engineCommands[speechEngine].prepare();
        view.modelState.textContent = `${readyLabel(speechEngine)} ready`;
        await hotkeys.bind(shortcut);
        logEvent("app.ready", `engine=${speechEngine} since_page_start_ms=${Math.round(performance.now())} model_ms=${Math.round(performance.now() - started)}`);
      } else {
        configureModelSetup(speechEngine);
        view.modelState.textContent = "Speech model required";
      }
    } catch (error) {
      view.modelState.textContent = `Setup needed: ${String(error)}`;
    }
  }

  async function initialize() {
    logEvent("app.initialize", `userAgent=${navigator.userAgent}`);
    renderShortcut();
    renderModels();
    updatePermissionSetup();
    // Loading the speech model is the slowest part of launch, so start it right
    // away instead of after the microphone and accessibility checks finish.
    await Promise.all([setupPermissions(), prepareSpeechModel()]);
  }

  window.addEventListener("beforeunload", () => recorder.dispose());
  void initialize();
}

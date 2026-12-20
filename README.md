<p align="center">
  <img src="src-tauri/icons/speakit-icon-v3.png" width="150" alt="SpeakIt icon">
</p>

<h1 align="center">SpeakIt</h1>

<p align="center"><strong>Free, private, on-device dictation for macOS.</strong></p>

<p align="center">
  <img src="https://img.shields.io/badge/macOS-13%2B-1f2421?style=flat-square&logo=apple&logoColor=white" alt="macOS 13 or newer">
  <img src="https://img.shields.io/badge/transcription-100%25%20local-ef603f?style=flat-square" alt="100 percent local transcription">
  <img src="https://img.shields.io/badge/cost-free-4a9c68?style=flat-square" alt="Free to use">
  <img src="https://img.shields.io/badge/release-0.2.49-fb6542?style=flat-square" alt="SpeakIt release 0.2.49">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-4468a6?style=flat-square" alt="GNU General Public License v3.0"></a>
</p>

<p align="center"><strong>Produced and created by Gabriel Pendleton.</strong></p>

SpeakIt is a free, local, Mac-first dictation app. Focus a text box, hold your shortcut, speak, and release. SpeakIt transcribes your voice on-device and pastes the result back into the app you were using.

No account, subscription, cloud transcription, or paid API is required.

<p align="center">
  <img src="docs/speakit-workflow.svg" width="100%" alt="Hold your shortcut, speak, and paste into the focused text field">
</p>

## Features

- Canary 180M Flash as the default local engine, with a dictation language picker for English, German, French, and Spanish
- Optional Parakeet TDT 0.6B v3 engine for 25 European languages, which detects the language you speak
- Optional Whisper `small.en` engine for English dictation
- Fast on-device transcription optimized for Apple Silicon
- Conversational punctuation that breaks up common run-on dictation, recognizes likely questions, and preserves punctuation supplied by the speech model
- Filler words such as “um,” “uh,” “ähm,” and “euh” are removed in every language, and each dictation starts with a capital and ends with punctuation
- Spoken punctuation commands including “comma,” “period,” “question mark,” “new line,” and “new paragraph” (English)
- Customizable global push-to-talk shortcut
- Background operation after the main window is closed
- Automatic paste into the previously focused application
- Focus-preserving paste that avoids reactivating an already-focused app or raising its background windows
- Automatic cleanup of dictated clipboard text shortly after a successful paste
- Slide-out navigation with a dedicated local history view for the last five transcriptions
- Dedicated Speech models page with language, installation, and active-model information
- A fixed-size app window that cannot be accidentally expanded
- A click-through, voice-responsive rounded-bar waveform with quiet-room noise filtering
- Bottom-center overlay placement on the monitor containing the focused app
- Start and stop sound cues
- A recording-ready start cue that plays only after microphone capture is active, including after a cold background recovery
- Automatic recovery when another call app temporarily stalls microphone access
- Automatic replacement of stale or muted microphone tracks after switching between SpeakIt and a call app
- Delayed microphone recovery that reuses an in-progress request and retains a late successful connection instead of repeatedly restarting it
- Invisible audio-host wake-up when macOS suspends microphone reacquisition while SpeakIt is closed or sitting behind another app, with focus returned to the original app
- Live preview: with Canary Flash or Parakeet, your words appear above the listening waveform while you talk and correct themselves as you keep speaking
- Rapid-repeat dictation: begin the next recording while the previous result finishes processing
- A built-in diagnostics report for microphone, Accessibility, model, installation, and recent events
- One separator space after each dictation so consecutive sentences do not run together

## Requirements

- macOS 13 or newer
- Apple Silicon Mac for the current packaged build
- About 214 MB of disk space for Canary Flash; Parakeet optionally adds about 670 MB and Whisper about 466 MB
- Microphone permission for recording
- Accessibility permission for detecting the active app and pasting text

## Installation

1. Open the SpeakIt DMG.
2. Drag SpeakIt into the Applications folder.
3. Quit any older copy before opening the new Applications copy.
4. Allow Microphone and Accessibility access when macOS asks.
5. Download the local speech model from the setup screen.

Run SpeakIt from Applications rather than directly from the mounted installer. macOS permissions are associated with the installed and signed application copy.

## Using SpeakIt

1. Click the text field where you want the result.
2. Hold the configured shortcut.
3. Begin speaking after the start sound and listening waveform appear. The start sound now confirms that microphone capture is active.
4. Release the shortcut when finished.
5. SpeakIt transcribes locally, restores the original app, and pastes the text.

Speak naturally and SpeakIt will conservatively format clear conversational transitions and questions. For exact control, say **“comma,” “period,” “question mark,” “new line,”** or **“new paragraph.”**

With Canary Flash or Parakeet, **Live preview** shows a rough transcript above the waveform while you are still talking. Words can change as SpeakIt hears more of the sentence. Nothing is pasted until you release the shortcut, and the pasted text comes from one final pass over the whole recording. Turn it off under **Speech models → Live preview**. Whisper small.en is too slow to preview, so it shows only the waveform.

You do not have to wait for the previous transcription to finish before starting another recording. SpeakIt processes completed recordings in order and remembers the target application for each one.

The shortcut can be changed from the SpeakIt window and is saved between launches. The listening overlay appears on the monitor containing the focused application window and remains there for that recording.

Closing the SpeakIt window keeps dictation active in the background. Click the SpeakIt Dock icon to reopen the window, or use **Command-Q** when you want to quit SpeakIt completely.

Open the menu at the top left and choose **History** to see your newest five transcriptions. Use **Copy** to put an entry back on the clipboard or **Delete** to remove it from local history. Older entries are replaced automatically. Audio recordings are not saved.

Canary 180M Flash is the default speech engine. Open the top-left menu and choose **Speech models** to install or switch models, see their supported languages, and choose your **Dictation language** (English, German, French, or Spanish). The language applies to Canary Flash; Parakeet detects the language on its own, and Whisper small.en always transcribes English. Transcription timing and the selected engine are recorded in the local diagnostics log.

After automatic paste, SpeakIt clears its dictated text from the clipboard after a short delay. Different content copied in the meantime is left alone. If the paste helper fails, clipboard cleanup is skipped so you can paste manually. Copying an entry manually from history keeps it on the clipboard until you replace it.

## Privacy

Audio and transcripts remain on the Mac. SpeakIt does not send dictation to a transcription service. Network access is used only to download the open-source speech model you choose.

The model is stored under:

```text
~/Library/Application Support/SpeakIt/models/
```

## Permissions and troubleshooting

SpeakIt needs two macOS permissions:

- **Microphone:** records audio only while dictation is active.
- **Accessibility:** identifies the active application, restores it after transcription, and performs the paste command.

If automatic paste stops working, open **System Settings → Privacy & Security → Accessibility**, verify that the installed SpeakIt application is enabled, then restart SpeakIt.

If a call app such as Google Meet is opening, closing, or switching microphones, SpeakIt cancels a stalled recording start instead of remaining frozen. It also detects a stale or muted warmed-up microphone track and requests a fresh one on the next attempt. If macOS suspends that request while SpeakIt's main window is closed or behind another app, SpeakIt briefly wakes its invisible audio host, reacquires the microphone, restores the window to its previous state, and returns focus to the original app. A connection delivered after the first wait times out is retained, and retries reuse the same pending request rather than starting competing microphone requests.

Use **Run check** in SpeakIt's System diagnostics section to verify the microphone signal, Accessibility status, model installation, app location, and recent event timing. The report can be copied when filing an issue.

## Current scope

SpeakIt is a voice-to-text dictation app for macOS.

- **Languages:** with Canary 180M Flash, the default engine, you can dictate in English, German, French, or Spanish. Choose the language under **Speech models → Dictation language**; it defaults to English. Whisper small.en is English only, so it ignores this setting. For any other European language, install **Parakeet TDT 0.6B v3**: it understands Bulgarian, Croatian, Czech, Danish, Dutch, English, Estonian, Finnish, French, German, Greek, Hungarian, Italian, Latvian, Lithuanian, Maltese, Polish, Portuguese, Romanian, Russian, Slovak, Slovenian, Spanish, Swedish, and Ukrainian, and picks the language from what you say. SpeakIt transcribes and does not translate.
- **English-only formatting:** spoken punctuation commands (such as “comma” and “new line”) and conversational punctuation only apply to English. In other languages SpeakIt keeps the punctuation the model produces, removes filler sounds, and makes sure each dictation starts with a capital and ends with punctuation. Words that are fillers in one language but real words in another (such as German “um”) are kept unless the language is known to be English.
- **Not included:** Google Calendar integration and local note storage.

## Creator

SpeakIt was conceived, produced, and created by **Gabriel Pendleton**.

## Speech model credits

- Whisper `small.en` is provided by the [whisper.cpp model project](https://huggingface.co/ggerganov/whisper.cpp).
- Parakeet TDT 0.6B v3 was created by [NVIDIA](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3) and is offered under CC-BY-4.0. SpeakIt uses the [community ONNX conversion](https://huggingface.co/istupakov/parakeet-tdt-0.6b-v3-onnx).
- Canary 180M Flash was created by [NVIDIA](https://huggingface.co/nvidia/canary-180m-flash) and is offered under CC-BY-4.0. SpeakIt uses the [community ONNX conversion](https://huggingface.co/istupakov/canary-180m-flash-onnx) for local experimental inference.

## License

Copyright © 2026 Gabriel Pendleton.

SpeakIt is free software licensed under the **GNU General Public License v3.0**. You may use, study, modify, and distribute it under the terms of the GPL-3.0. Distributed modifications must remain open source under the same license and preserve the required notices.

See the full [LICENSE](LICENSE) or read the [GPL-3.0 overview](https://choosealicense.com/licenses/gpl-3.0/).

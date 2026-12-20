//! NVIDIA Parakeet TDT 0.6B v3: a multilingual engine that recognises 25
//! European languages, detects the spoken language on its own and writes
//! punctuation and capitals.

use std::{
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
    time::Instant,
};
use tauri::Emitter;
use transcribe_rs::onnx::{
    parakeet::{ParakeetModel, ParakeetParams},
    Quantization,
};

use crate::{canary::download_file, logging::append_log, speech::finalize_transcript_in};

const REPO: &str = "https://huggingface.co/istupakov/parakeet-tdt-0.6b-v3-onnx/resolve/main";
const FILES: [&str; 4] = [
    "nemo128.onnx",
    "encoder-model.int8.onnx",
    "decoder_joint-model.int8.onnx",
    "vocab.txt",
];
const PROGRESS_EVENT: &str = "parakeet-download-progress";
static PARAKEET_MODEL: OnceLock<Mutex<ParakeetModel>> = OnceLock::new();
// Serializes loading so a startup preload and a prepare/transcribe call that
// arrive together share one load instead of each reading the model from disk.
static PARAKEET_LOAD: Mutex<()> = Mutex::new(());

fn model_dir() -> Result<PathBuf, String> {
    let mut path = dirs::data_local_dir().ok_or("Could not find the app data folder")?;
    path.push("SpeakIt");
    path.push("models");
    path.push("parakeet-tdt-0.6b-v3");
    Ok(path)
}

fn files_ready(path: &Path) -> bool {
    FILES.iter().all(|name| path.join(name).is_file())
}

pub(crate) fn model_size_bytes() -> u64 {
    let Ok(path) = model_dir() else {
        return 0;
    };
    FILES
        .iter()
        .filter_map(|name| std::fs::metadata(path.join(name)).ok())
        .map(|metadata| metadata.len())
        .sum()
}

fn parakeet_model() -> Result<&'static Mutex<ParakeetModel>, String> {
    if let Some(model) = PARAKEET_MODEL.get() {
        return Ok(model);
    }
    let _loading = PARAKEET_LOAD
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    if let Some(model) = PARAKEET_MODEL.get() {
        return Ok(model);
    }
    let path = model_dir()?;
    if !files_ready(&path) {
        return Err("Parakeet has not finished downloading".into());
    }
    let model = ParakeetModel::load(&path, &Quantization::Int8)
        .map_err(|error| format!("Could not load Parakeet: {error}"))?;
    let _ = PARAKEET_MODEL.set(Mutex::new(model));
    PARAKEET_MODEL
        .get()
        .ok_or_else(|| "Could not keep Parakeet ready".into())
}

#[tauri::command]
pub(crate) fn parakeet_ready() -> Result<bool, String> {
    Ok(files_ready(&model_dir()?))
}

/// Loads Parakeet into memory ahead of the first prepare call. Used at launch.
pub(crate) fn preload() -> Result<(), String> {
    parakeet_model().map(|_| ())
}

#[tauri::command]
pub(crate) async fn prepare_parakeet_model() -> Result<(), String> {
    append_log("parakeet.prepare.start", "");
    let started = Instant::now();
    let result = tauri::async_runtime::spawn_blocking(|| parakeet_model().map(|_| ()))
        .await
        .map_err(|error| error.to_string())?;
    match &result {
        Ok(()) => {
            crate::preload::remember_engine(crate::preload::Engine::Parakeet);
            append_log(
                "parakeet.prepare.complete",
                &format!("elapsed_ms={}", started.elapsed().as_millis()),
            )
        }
        Err(error) => append_log("parakeet.prepare.failed", error),
    }
    result
}

#[tauri::command]
pub(crate) async fn download_parakeet_model(app: tauri::AppHandle) -> Result<(), String> {
    let directory = model_dir()?;
    tokio::fs::create_dir_all(&directory)
        .await
        .map_err(|error| error.to_string())?;
    append_log("parakeet.download.start", "Parakeet TDT 0.6B v3 int8");
    for (index, name) in FILES.iter().enumerate() {
        let destination = directory.join(name);
        if destination.is_file() {
            let _ = app.emit_to(
                "main",
                PROGRESS_EVENT,
                (index + 1) as f64 / FILES.len() as f64 * 100.0,
            );
            continue;
        }
        let url = format!("{REPO}/{name}");
        download_file(&app, PROGRESS_EVENT, &url, &destination, index, FILES.len())
            .await
            .map_err(|error| format!("Parakeet {error}"))?;
    }
    append_log("parakeet.download.complete", "ok");
    Ok(())
}

/// Live-preview pass: runs only when Parakeet is already loaded and not busy
/// with another pass, so a preview never delays or queues behind the final
/// transcription.
pub(crate) fn try_transcribe_parakeet(samples: &[f32]) -> Result<Option<String>, String> {
    let Some(model) = PARAKEET_MODEL.get() else {
        return Ok(None);
    };
    let mut guard = match model.try_lock() {
        Ok(guard) => guard,
        Err(std::sync::TryLockError::WouldBlock) => return Ok(None),
        Err(std::sync::TryLockError::Poisoned(_)) => {
            return Err("Parakeet became unavailable".to_string())
        }
    };
    let result = guard
        .transcribe_with(samples, &ParakeetParams::default())
        .map_err(|error| format!("Parakeet transcription failed: {error}"))?;
    Ok(Some(finalize_transcript_in(&result.text, "auto")))
}

/// Transcribes in whatever language was spoken. `language` only picks the
/// cleanup rules: "auto" applies the ones that are safe in every language.
pub(crate) fn transcribe_parakeet(samples: &[f32], language: &str) -> Result<String, String> {
    let model = parakeet_model()?;
    let mut guard = model
        .lock()
        .map_err(|_| "Parakeet became unavailable".to_string())?;
    let result = guard
        .transcribe_with(samples, &ParakeetParams::default())
        .map_err(|error| format!("Parakeet transcription failed: {error}"))?;
    Ok(finalize_transcript_in(&result.text, language))
}

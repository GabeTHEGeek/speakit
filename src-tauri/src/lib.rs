mod canary;
mod diagnostics;
mod feedback;
mod insertion;
mod logging;
mod overlay;
mod parakeet;
mod permissions;
mod preload;
mod process;
mod speech;
mod window_lifecycle;

use canary::{canary_ready, download_canary_model, prepare_canary_model};
use diagnostics::diagnostics;
use feedback::{play_activation_sound, play_stop_sound};
use insertion::{focused_text_target, frontmost_app, frontmost_target, paste_text};
use logging::{append_log, log_event};
use overlay::{hide_overlay, main_window_target, show_overlay};
use parakeet::{download_parakeet_model, parakeet_ready, prepare_parakeet_model};
use permissions::{accessibility_ready, app_install_location, request_accessibility_permission};
use speech::{download_model, model_ready, prepare_model, transcribe, transcribe_preview};
use tauri::Manager;
use window_lifecycle::{
    main_window_is_parked, park_main_window, release_audio_host, restore_main_window,
    wake_audio_host,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|_app| {
            // Start reading the speech model from disk while the webview boots,
            // so it is usually ready by the time the UI asks for it.
            preload::start();
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    if let Err(error) = park_main_window(window) {
                        append_log("window.park.failed", &error);
                        let _ = window.hide();
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            model_ready,
            prepare_model,
            download_model,
            transcribe,
            transcribe_preview,
            canary_ready,
            download_canary_model,
            prepare_canary_model,
            parakeet_ready,
            download_parakeet_model,
            prepare_parakeet_model,
            play_activation_sound,
            play_stop_sound,
            paste_text,
            focused_text_target,
            frontmost_app,
            frontmost_target,
            accessibility_ready,
            request_accessibility_permission,
            app_install_location,
            show_overlay,
            hide_overlay,
            main_window_target,
            log_event,
            diagnostics,
            wake_audio_host,
            release_audio_host
        ])
        .build(tauri::generate_context!())
        .expect("error while building SpeakIt");

    app.run(|app_handle, event| {
        if let tauri::RunEvent::Reopen {
            has_visible_windows,
            ..
        } = event
        {
            if main_window_is_parked() || !has_visible_windows {
                if let Some(window) = app_handle.get_webview_window("main") {
                    if let Err(error) = restore_main_window(&window) {
                        append_log("window.reopen.failed", &error);
                    }
                }
            } else {
                append_log("window.reopen.ignored", "another SpeakIt window is visible");
            }
        }
    });
}

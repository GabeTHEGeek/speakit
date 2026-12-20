use std::sync::atomic::{AtomicBool, AtomicU8, Ordering};

use tauri::{Manager, WebviewWindow, Window};

use crate::{insertion::activate_process, logging::append_log};

static MAIN_WINDOW_PARKED: AtomicBool = AtomicBool::new(false);
static AUDIO_HOST_WAKE_MODE: AtomicU8 = AtomicU8::new(0);
const AUDIO_HOST_WAKE_PARKED: u8 = 1;
const AUDIO_HOST_WAKE_BACKGROUND: u8 = 2;

fn audio_host_wake_mode(was_parked: bool) -> u8 {
    if was_parked {
        AUDIO_HOST_WAKE_PARKED
    } else {
        AUDIO_HOST_WAKE_BACKGROUND
    }
}

pub(crate) fn park_main_window(window: &Window) -> Result<(), String> {
    set_native_window_state(window.ns_window().map_err(|error| error.to_string())?, true);
    window
        .set_focusable(false)
        .map_err(|error| error.to_string())?;
    MAIN_WINDOW_PARKED.store(true, Ordering::Release);
    AUDIO_HOST_WAKE_MODE.store(0, Ordering::Release);
    append_log(
        "window.parked",
        "close button; invisible audio host remains awake",
    );
    Ok(())
}

pub(crate) fn restore_main_window(window: &WebviewWindow) -> Result<(), String> {
    set_native_window_state(
        window.ns_window().map_err(|error| error.to_string())?,
        false,
    );
    window
        .set_focusable(true)
        .map_err(|error| error.to_string())?;
    window.show().map_err(|error| error.to_string())?;
    window.set_focus().map_err(|error| error.to_string())?;
    MAIN_WINDOW_PARKED.store(false, Ordering::Release);
    AUDIO_HOST_WAKE_MODE.store(0, Ordering::Release);
    append_log("window.reopened", "dock icon; restored parked window");
    Ok(())
}

pub(crate) fn main_window_is_parked() -> bool {
    MAIN_WINDOW_PARKED.load(Ordering::Acquire)
}

#[tauri::command]
pub(crate) fn wake_audio_host(app: tauri::AppHandle) -> Result<bool, String> {
    let window = app
        .get_webview_window("main")
        .ok_or("SpeakIt audio host is unavailable")?;
    let was_parked = main_window_is_parked();
    window
        .set_focusable(true)
        .map_err(|error| error.to_string())?;
    window.show().map_err(|error| error.to_string())?;
    if !was_parked {
        set_native_window_state(window.ns_window().map_err(|error| error.to_string())?, true);
    }
    if let Err(error) = window.set_focus() {
        if !was_parked {
            set_native_window_state(
                window
                    .ns_window()
                    .map_err(|native_error| native_error.to_string())?,
                false,
            );
        }
        return Err(error.to_string());
    }
    let mode = audio_host_wake_mode(was_parked);
    AUDIO_HOST_WAKE_MODE.store(mode, Ordering::Release);
    append_log(
        "microphone.host.woken",
        if was_parked {
            "mode=parked; webview focused invisibly for microphone reacquisition"
        } else {
            "mode=background; visible window temporarily hidden and focused for microphone reacquisition"
        },
    );
    Ok(true)
}

#[tauri::command]
pub(crate) fn release_audio_host(app: tauri::AppHandle, target_pid: i32) -> Result<(), String> {
    let mode = AUDIO_HOST_WAKE_MODE.swap(0, Ordering::AcqRel);
    if mode == 0 {
        return Ok(());
    }
    let window = app
        .get_webview_window("main")
        .ok_or("SpeakIt audio host is unavailable")?;
    if mode == AUDIO_HOST_WAKE_PARKED {
        if !main_window_is_parked() {
            return Ok(());
        }
        window
            .set_focusable(false)
            .map_err(|error| error.to_string())?;
        activate_process(target_pid)?;
    } else {
        let activation_result = activate_process(target_pid);
        set_native_window_state(
            window.ns_window().map_err(|error| error.to_string())?,
            false,
        );
        window
            .set_focusable(true)
            .map_err(|error| error.to_string())?;
        activation_result?;
    }
    append_log(
        "microphone.host.released",
        &format!(
            "mode={} returned focus to pid={target_pid}",
            if mode == AUDIO_HOST_WAKE_PARKED {
                "parked"
            } else {
                "background"
            }
        ),
    );
    Ok(())
}

#[cfg(target_os = "macos")]
fn set_native_window_state(pointer: *mut std::ffi::c_void, parked: bool) {
    // SAFETY: Tauri owns this NSWindow for the full lifetime of WebviewWindow,
    // and window lifecycle callbacks run on the macOS main thread.
    let native: &objc2::runtime::AnyObject = unsafe { &*pointer.cast() };
    let alpha = if parked { 0.001_f64 } else { 1.0_f64 };
    unsafe {
        let _: () = objc2::msg_send![native, setIgnoresMouseEvents: parked];
        let _: () = objc2::msg_send![native, setAlphaValue: alpha];
    }
}

#[cfg(not(target_os = "macos"))]
fn set_native_window_state(_pointer: *mut std::ffi::c_void, _parked: bool) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn microphone_host_wakes_for_parked_and_background_windows() {
        assert_eq!(audio_host_wake_mode(true), AUDIO_HOST_WAKE_PARKED);
        assert_eq!(audio_host_wake_mode(false), AUDIO_HOST_WAKE_BACKGROUND);
    }
}

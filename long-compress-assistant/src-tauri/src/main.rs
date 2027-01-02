#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
#![allow(unexpected_cfgs)]

use long_compress_assistant::database;
use long_compress_assistant::utils::app_paths::{app_data_dir, preview_cache_dir};

use long_compress_assistant::commands::compression_profile::CompressionProfileServiceState;
use long_compress_assistant::commands::encrypted_password::EncryptedPasswordServiceState;
use long_compress_assistant::commands::watch_folder::WatchFolderServiceState;
use long_compress_assistant::services::decompression_profile_service::DecompressionProfileService;

use interprocess::local_socket::{
    prelude::*, GenericFilePath, GenericNamespaced, ListenerOptions, Stream,
};
use std::io::{BufRead, BufReader, Read, Write};
use tauri::Manager;
use long_compress_assistant::system_integration::window_memory::WindowMemory;
use long_compress_assistant::system_integration::{window_activity, tray_idle};
use window_shadows::set_shadow;

use long_compress_assistant::commands::system_integration::{ContextAction, DesktopBehaviorState};

#[cfg(all(target_os = "windows", not(any(feature = "desktop-e2e", feature = "portable-preview"))))]
fn schedule_context_menu_refresh_retries(app_path: String) {
    tauri::async_runtime::spawn(async move {
        // A passive Tauri update can finish the previous uninstaller's registry
        // cleanup after the new process has started. Recheck after that hand-off
        // instead of requiring the user to launch the application a second time.
        for delay_seconds in [2, 4] {
            tokio::time::sleep(std::time::Duration::from_secs(delay_seconds)).await;
            if let Err(error) = long_compress_assistant::system_integration::context_menu::refresh_context_menu_if_present(
                &app_path,
            ) {
                eprintln!("Failed to retry Explorer context menu refresh: {error}");
            }
        }
    });
}

#[cfg(not(any(feature = "desktop-e2e", feature = "portable-preview")))]
const INSTANCE_NAME: &str = "com.longcompress.assistant.desktop";
#[cfg(feature = "desktop-e2e")]
const INSTANCE_NAME_PREFIX: &str = "com.longcompress.assistant.desktop.e2e";
#[cfg(not(any(feature = "desktop-e2e", feature = "portable-preview")))]
const INSTANCE_SOCKET_NAME: &str = "com.longcompress.assistant.desktop.sock";
#[cfg(feature = "desktop-e2e")]
const INSTANCE_SOCKET_NAME_PREFIX: &str = "com.longcompress.assistant.desktop.e2e";

#[cfg(not(feature = "desktop-e2e"))]
fn instance_name() -> String {
    #[cfg(feature = "portable-preview")]
    { long_compress_assistant::utils::portable::layout().instance_id() }
    #[cfg(not(feature = "portable-preview"))]
    { INSTANCE_NAME.to_string() }
}

#[cfg(feature = "desktop-e2e")]
fn desktop_e2e_instance_id() -> String {
    let id: String = std::env::var("LONG_DECOMPRESS_E2E_INSTANCE_ID")
        .unwrap_or_else(|_| "default".to_string())
        .chars()
        .filter(|character| character.is_ascii_alphanumeric() || matches!(character, '-' | '_'))
        .take(48)
        .collect();
    if id.is_empty() {
        "default".to_string()
    } else {
        id
    }
}

#[cfg(feature = "desktop-e2e")]
fn instance_name() -> String {
    format!("{INSTANCE_NAME_PREFIX}.{}", desktop_e2e_instance_id())
}

#[cfg(not(feature = "desktop-e2e"))]
fn instance_socket_name_value() -> String {
    #[cfg(feature = "portable-preview")]
    { format!("{}.sock", instance_name()) }
    #[cfg(not(feature = "portable-preview"))]
    { INSTANCE_SOCKET_NAME.to_string() }
}

#[cfg(feature = "desktop-e2e")]
fn instance_socket_name_value() -> String {
    format!(
        "{INSTANCE_SOCKET_NAME_PREFIX}.{}.sock",
        desktop_e2e_instance_id()
    )
}

fn parse_context_action(args: &[String]) -> Option<ContextAction> {
    let actions = [
        ("--checksum-create", "context-checksum-create"),
        ("--checksum-verify", "context-checksum-verify"),
        ("--extract-here", "context-extract-here"),
        ("--extract-to", "context-extract-to"),
        ("--extract-choose", "context-extract-choose"),
        ("--open-archive", "context-system-open"),
        ("--quick-extract", "context-quick-extract"),
        ("--quick-pack", "context-quick-pack"),
        ("--test-archive", "context-test-archive"),
        ("--repair-archive", "context-repair-archive"),
        ("--compress-zip", "context-compress-zip"),
        ("--compress-7z", "context-compress-7z"),
        ("--compress-custom", "context-compress-custom"),
        ("--compress-encrypted", "context-compress-encrypted"),
        ("--compress-split", "context-compress-split"),
        ("--image-compress", "context-image-compress"),
        ("--image-webp", "context-image-webp"),
        ("--image-resize", "context-image-resize"),
        ("--browse-archive", "context-browse-archive"),
        ("--convert-archive", "context-convert-archive"),
        ("--reconfigure-archive", "context-reconfigure-archive"),
        ("--open", "context-open"),
        ("--context-menu", "context-open"),
    ];

    for (flag, event) in actions {
        if let Some(pos) = args.iter().position(|arg| arg == flag) {
            let files = args
                .iter()
                .skip(pos + 1)
                .take_while(|arg| !arg.starts_with("--"))
                .filter(|arg| !arg.starts_with('%'))
                .cloned()
                .collect();
            return Some(ContextAction {
                action: event.to_string(),
                files,
            });
        }
    }
    // Windows Open With also invokes applications with bare file arguments.
    // Other command-line switches (including autostart) are never file opens.
    let files: Vec<String> = args.iter().skip(1).filter(|arg| !arg.starts_with('%')).cloned().collect();
    if !files.is_empty() && files.iter().all(|arg| !arg.starts_with('-') && std::path::Path::new(arg).is_absolute()) {
        return Some(ContextAction { action: "context-system-open".into(), files });
    }
    None
}

fn is_auto_start_activation(args: &[String]) -> bool {
    (!cfg!(feature = "portable-preview") || cfg!(feature = "desktop-e2e"))
        && args.iter().any(|argument| argument == "--autostart")
}

#[cfg(feature = "desktop-e2e")]
fn auto_start_probe_path(args: &[String]) -> Option<String> {
    let position = args
        .iter()
        .position(|argument| argument == "--desktop-e2e-autostart-probe")?;
    args.get(position + 1).cloned()
}

fn instance_socket_name() -> std::io::Result<interprocess::local_socket::Name<'static>> {
    let socket_name = instance_socket_name_value();
    if GenericNamespaced::is_supported() {
        socket_name.to_ns_name::<GenericNamespaced>()
    } else {
        #[cfg(not(feature = "desktop-e2e"))]
        {
            "/tmp/long-compress-assistant.sock".to_fs_name::<GenericFilePath>()
        }
        #[cfg(feature = "desktop-e2e")]
        {
            format!("/tmp/{socket_name}").to_fs_name::<GenericFilePath>()
        }
    }
}

fn forward_to_running_instance(args: &[String]) -> bool {
    for _ in 0..20 {
        let stream = instance_socket_name().and_then(Stream::connect);
        if let Ok(mut stream) = stream {
            if let Ok(payload) = serde_json::to_vec(args) {
                if stream.write_all(&payload).is_ok()
                    && stream.write_all(b"\n").is_ok()
                    && stream.flush().is_ok()
                {
                    let mut acknowledgement = String::new();
                    if BufReader::new(stream)
                        .read_line(&mut acknowledgement)
                        .is_ok()
                    {
                        return acknowledgement.trim() == "ok";
                    }
                }
            }
        }
        std::thread::sleep(std::time::Duration::from_millis(50));
    }
    false
}

#[cfg(feature = "desktop-e2e")]
fn write_restore_visibility_probe(args: &[String], window: &tauri::Window) {
    let Some(position) = args.iter().position(|arg| arg == "--desktop-e2e-restore") else {
        return;
    };
    let Some(marker_path) = args.get(position + 1) else {
        return;
    };
    let visibility = if window.is_visible().unwrap_or(false) {
        "visible"
    } else {
        "hidden"
    };
    let _ = std::fs::write(marker_path, visibility);
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if let Some(position) = args
        .iter()
        .position(|argument| argument == "--internal-video-engine-preflight-report")
    {
        let Some(report_path) = args.get(position + 1) else {
            std::process::exit(3);
        };
        let executable_path = match std::env::current_exe() {
            Ok(path) => path,
            Err(_) => std::process::exit(3),
        };
        let exit_code = match long_compress_assistant::services::video_engine::write_installed_video_engine_preflight_report(
            &executable_path,
            std::path::Path::new(report_path),
        ) {
            Ok(true) => 0,
            Ok(false) => 2,
            Err(_) => 3,
        };
        std::process::exit(exit_code);
    }
    if let Some(position) = args
        .iter()
        .position(|argument| argument == "--internal-pdf-engine-preflight-report")
    {
        let Some(report_path) = args.get(position + 1) else {
            std::process::exit(3);
        };
        let executable_path = match std::env::current_exe() {
            Ok(path) => path,
            Err(_) => std::process::exit(3),
        };
        let exit_code = match long_compress_assistant::services::pdf_engine::write_installed_pdf_engine_preflight_report(
            &executable_path,
            std::path::Path::new(report_path),
        ) {
            Ok(true) => 0,
            Ok(false) => 2,
            Err(_) => 3,
        };
        std::process::exit(exit_code);
    }

    #[cfg(all(feature = "portable-preview", not(feature = "desktop-e2e")))]
    if let Err(error) = long_compress_assistant::utils::portable::initialize() {
        rfd::MessageDialog::new()
            .set_title("Long解压")
            .set_description(format!("无法写入便携版资料目录。请将软件解压到可写的文件夹后再打开。\n{error}"))
            .set_level(rfd::MessageLevel::Error)
            .show();
        return;
    }
    let instance_name = instance_name();
    let instance = single_instance::SingleInstance::new(&instance_name)
        .expect("failed to create application instance guard");
    let auto_start_activation = is_auto_start_activation(&args);
    #[cfg(feature = "desktop-e2e")]
    let auto_start_probe_path = auto_start_probe_path(&args);
    if !instance.is_single() {
        // A logon activation must never steal focus from an instance that is
        // already running in the tray.
        if is_auto_start_activation(&args) {
            return;
        }
        if !forward_to_running_instance(&args) {
            rfd::MessageDialog::new()
                .set_title("Long解压")
                .set_description(
                    if cfg!(feature = "portable-preview") {
                        "便携版已在运行，未能发送本次操作。请回到原窗口重试。"
                    } else {
                        "软件已经在运行，但无法将本次操作发送到现有窗口。请从托盘打开软件后重试。"
                    },
                )
                .set_level(rfd::MessageLevel::Error)
                .show();
        }
        return;
    }
    let mut ipc_listener = instance_socket_name()
        .and_then(|name| {
            ListenerOptions::new()
                .name(name)
                .try_overwrite(true)
                .create_sync()
        })
        .map_err(|error| {
            rfd::MessageDialog::new()
                .set_title("Long解压")
                .set_description(format!(
                    "单实例通信初始化失败：{}\n右键操作可能无法唤醒当前窗口。",
                    error
                ))
                .set_level(rfd::MessageLevel::Warning)
                .show();
            error
        })
        .ok();

    let data_dir = app_data_dir();

    if !data_dir.exists() {
        if let Err(e) = std::fs::create_dir_all(&data_dir) {
            eprintln!("Failed to create data directory at {:?}: {}", data_dir, e);
        }
    }

    // 数据库路径指向 data_dir
    let db_path = data_dir.join("data.db");

    let context = tauri::generate_context!();
    // Without an explicit data directory Tauri creates an installed-edition
    // folder in LocalAppData even if WebView2's environment points elsewhere.
    #[cfg(all(feature = "portable-preview", not(feature = "desktop-e2e")))]
    let (context, portable_windows) = {
        let mut context = context;
        context.config_mut().tauri.updater.active = false;
        let windows = std::mem::take(&mut context.config_mut().tauri.windows);
        (context, windows)
    };

    let builder = tauri::Builder::default();
    // Disposable Windows desktops have no Explorer notification area.
    // Their test IPC invokes the same exit handler as the tray menu.
    let builder = if cfg!(feature = "portable-preview")
        || (cfg!(feature = "desktop-e2e") && std::env::var_os("LONG_E2E_TRAY_LOG").is_some())
    {
        builder
    } else {
        builder
            .system_tray(long_compress_assistant::system_integration::setup_tray())
            .on_system_tray_event(long_compress_assistant::system_integration::handle_tray_event)
    };
    builder
        .on_page_load(move |window, _payload| {
            // Configured windows can become visible again when their WebView
            // finishes loading, so enforce the logon activation contract at
            // the final native page-load boundary as well as during setup.
            if auto_start_activation {
                let _ = window_activity::hide(&window);
                #[cfg(feature = "desktop-e2e")]
                if let Some(marker_path) = auto_start_probe_path.as_ref() {
                    let visibility = if window.is_visible().unwrap_or(false) {
                        "visible"
                    } else {
                        "hidden"
                    };
                    let _ = std::fs::write(marker_path, visibility);
                }
            } else if window.label() == "main" {
                let _ = window.show();
                window_activity::sync(&window);
            }
        })
        .manage(EncryptedPasswordServiceState::new(data_dir.clone()))
        .manage(CompressionProfileServiceState::new())
        .manage(WatchFolderServiceState::new())
        .manage(DesktopBehaviorState::default())
        .manage(tray_idle::TrayIdle::default())
        .manage(WindowMemory::new(data_dir.clone()))
        .manage(long_compress_assistant::services::archive_entry_open::ArchiveEntryOpenCache::new(preview_cache_dir()))
        .on_window_event(|event| {
            if matches!(event.event(), tauri::WindowEvent::Resized(_) | tauri::WindowEvent::Focused(true)) {
                window_activity::sync(event.window());
            }
            if let Some(memory) = event.window().try_state::<WindowMemory>() {
                memory.on_event(event.window(), event.event());
            }
            if let tauri::WindowEvent::CloseRequested { api, .. } = event.event() {
                api.prevent_close();
                let state = event.window().state::<DesktopBehaviorState>();
                if let Err(error) = long_compress_assistant::commands::system_integration::handle_window_close(event.window(), &state) {
                    eprintln!("Failed to handle window close: {}", error);
                }
            }
        })
        .setup(move |app| {
            #[cfg(all(feature = "portable-preview", not(feature = "desktop-e2e")))]
            for config in portable_windows {
                let layout = long_compress_assistant::utils::portable::layout();
                // Set the edition before Vue loads preferences or schedules any
                // Windows integration. Only the portable binary supplies it.
                let data = serde_json::to_string(&layout.data.to_string_lossy())?;
                tauri::WindowBuilder::from_config(app, config)
                    .initialization_script(&format!("window.__LONG_PORTABLE_DATA__ = {data};"))
                    .data_directory(layout.webview.clone())
                    .build()?;
            }
            let window = match app.get_window("main") {
                Some(w) => w,
                None => {
                    eprintln!("Main window not available during setup");
                    return Ok(());
                }
            };
            app.state::<WindowMemory>().restore(&window);
            if is_auto_start_activation(&args) {
                let _ = window.hide();
            }
            #[cfg(any(target_os = "windows", target_os = "macos"))]
            let _ = set_shadow(&window, true);

            #[cfg(not(any(feature = "desktop-e2e", feature = "portable-preview")))]
            if let Ok(exe_path) = std::env::current_exe() {
                #[cfg(all(target_os = "windows", not(debug_assertions)))]
                if let Err(error) = long_compress_assistant::system_integration::file_association::refresh_archive_opening_if_present(&exe_path) {
                    eprintln!("Failed to refresh archive opening candidates: {}", error);
                }
                let exe_path = exe_path.to_string_lossy().into_owned();
                if let Err(error) = long_compress_assistant::system_integration::context_menu::refresh_context_menu_if_present(
                    &exe_path,
                ) {
                    eprintln!("Failed to refresh Explorer context menu: {}", error);
                }
                #[cfg(target_os = "windows")]
                schedule_context_menu_refresh_retries(exe_path);
            }

            // 初始化数据库
            tauri::async_runtime::block_on(async {
                match database::connection::DatabaseConnection::new(&db_path, None).await {
                    Ok(conn) => {
                        if let Err(e) = database::connection::set_global_connection(conn).await {
                            eprintln!("Failed to set global database connection: {}", e);
                        } else {
                            // 初始化配置组服务
                            if let Ok(pool) = database::connection::get_pool().await {
                                use long_compress_assistant::services::compression_profile_service::CompressionProfileService;
                                let profile_service = CompressionProfileService::new(pool.clone());

                                // 初始化默认配置组
                                if let Err(e) = profile_service.init_default_profiles().await {
                                    eprintln!("Failed to initialize default profiles: {}", e);
                                }

                                // 设置到应用状态
                                let state: tauri::State<CompressionProfileServiceState> = app.state();
                                let mut service_lock = state.service.lock().await;
                                *service_lock = Some(profile_service);
                                drop(service_lock);

                                let watch_handle = app.handle();
                                let watch_service = long_compress_assistant::services::watch_folder_service::WatchFolderService::new(pool.clone(), move || {
                                    if let Some(window) = watch_handle.get_window("main") { tray_idle::wake(&window); }
                                    if let Err(error) = watch_handle.emit_all("watch-folder-batches-ready", ()) {
                                        log::warn!("Unable to notify the application about watch-folder drafts: {error}");
                                    }
                                });
                                if let Err(e) = watch_service.restore_active().await {
                                    eprintln!("Failed to restore task-template watch folders: {}", e);
                                }
                                let watch_state: tauri::State<WatchFolderServiceState> = app.state();
                                let mut watch_service_lock = watch_state.service.lock().await;
                                *watch_service_lock = Some(watch_service);
                                drop(watch_service_lock);

                                // 初始化解压配置组服务
                                let decompression_service = DecompressionProfileService::new(pool.clone());

                                // 创建表并初始化默认配置组
                                if let Err(e) = decompression_service.init_table().await {
                                    eprintln!("Failed to initialize decompression profiles table: {}", e);
                                }
                                if let Err(e) = decompression_service.init_default_profiles().await {
                                    eprintln!("Failed to initialize default decompression profiles: {}", e);
                                }

                                // 注册到应用状态
                                app.manage(decompression_service);
                            }
                        }
                    }
                    Err(e) => eprintln!("Failed to initialize database at {:?}: {}", db_path, e),
                }
            });

            // 初始化任务队列管理器（后台调度和执行）
            tauri::async_runtime::block_on(async {
                if let Err(e) = long_compress_assistant::task_queue::init_task_manager(app.handle()).await {
                    eprintln!("Failed to initialize task queue manager: {}", e);
                }
            });

            if let Some(action) = parse_context_action(&args) {
                if let Ok(mut pending) = app
                    .state::<DesktopBehaviorState>()
                    .pending_context_actions
                    .lock()
                {
                    pending.push(action);
                }
            }

            if let Some(listener) = ipc_listener.take() {
                let handle = app.handle().clone();
                std::thread::spawn(move || {
                    for incoming in listener.incoming() {
                        let Ok(stream) = incoming else { continue };
                        let connection_handle = handle.clone();
                        std::thread::spawn(move || {
                            let mut reader = BufReader::new(stream);
                            let mut payload = String::new();
                            if reader
                                .by_ref()
                                .take(256 * 1024)
                                .read_line(&mut payload)
                                .is_err()
                            {
                                return;
                            }
                            let Ok(args) = serde_json::from_str::<Vec<String>>(payload.trim()) else { return };
                            #[cfg(feature = "desktop-e2e")]
                            if args.get(1).is_some_and(|s| s == "--desktop-e2e-tray-quit") {
                                let _ = reader.get_mut().write_all(b"ok\n");
                                let _ = reader.get_mut().flush();
                                long_compress_assistant::system_integration::tray::request_exit(&connection_handle);
                                return;
                            }
                            let action = parse_context_action(&args);
                            let has_action = action.is_some();
                            if let Some(action) = action {
                                let state = connection_handle.state::<DesktopBehaviorState>();
                                if let Ok(mut pending) = state.pending_context_actions.lock() {
                                    pending.push(action);
                                };
                            }
                            if let Some(window) = connection_handle.get_window("main") {
                                let _ = window_activity::restore(&window);
                                #[cfg(feature = "desktop-e2e")]
                                write_restore_visibility_probe(&args, &window);
                            }
                            // Queue first, then resume the page before notifying it.
                            if has_action {
                                let _ = connection_handle.emit_all("context-actions-available", ());
                            }
                            let _ = reader.get_mut().write_all(b"ok\n");
                            let _ = reader.get_mut().flush();
                        });
                    }
                });
            }
            Ok(())
        })
        .manage(long_compress_assistant::commands::updater::UpdaterState::default())
        .invoke_handler(tauri::generate_handler![
            long_compress_assistant::commands::updater::check_app_update,
            long_compress_assistant::commands::updater::desktop_e2e_legacy_update_check,
            long_compress_assistant::commands::updater::install_app_update,
            long_compress_assistant::commands::compression::extract_file,
            long_compress_assistant::commands::compression::observe_queued_archive,
            long_compress_assistant::commands::compression::recover_extraction_workspaces,
            long_compress_assistant::commands::compression::extract_nested,
            long_compress_assistant::commands::compression::compare_extraction_conflict,
            long_compress_assistant::commands::compression::restore_conflict_comparisons,
            long_compress_assistant::commands::compression::cancel_conflict_comparison,
            long_compress_assistant::commands::compression::resolve_extraction_conflict,
            long_compress_assistant::commands::compression::verify_archive_password,
            long_compress_assistant::commands::compression::extract_multiple,
            long_compress_assistant::commands::compression::compress_files,
            long_compress_assistant::commands::archive_library::library_audit,
            long_compress_assistant::commands::archive_library::library_relocate,
            long_compress_assistant::commands::workflows::workflow_witness,
            long_compress_assistant::commands::workflows::workflow_check_reuse,
            long_compress_assistant::commands::workflows::workflow_run,
            long_compress_assistant::commands::source_comparison::comparison_read,
            long_compress_assistant::commands::source_comparison::comparison_package_prepare,
            long_compress_assistant::commands::source_comparison::comparison_verify,
            long_compress_assistant::commands::source_comparison::comparison_validate,
            long_compress_assistant::commands::source_comparison::comparison_output,
            long_compress_assistant::commands::source_comparison::comparison_retrieve,
            long_compress_assistant::commands::workflows::workflow_trigger_state,
            long_compress_assistant::commands::workflows::workflow_trigger_poll,
            long_compress_assistant::commands::workflows::workflow_trigger_save,
            long_compress_assistant::commands::workflows::workflow_trigger_enabled,
            long_compress_assistant::commands::workflows::workflow_trigger_delete,
            long_compress_assistant::commands::workflows::workflow_trigger_pause,
            long_compress_assistant::commands::workflows::workflow_trigger_claim,
            long_compress_assistant::commands::workflows::workflow_trigger_action,
            long_compress_assistant::commands::workflows::workflow_trigger_finish,
            long_compress_assistant::commands::workflows::workflow_schedule_save,
            long_compress_assistant::commands::workflows::workflow_schedule_action,
            long_compress_assistant::commands::workflows::workflow_state,
            long_compress_assistant::commands::workflows::workflow_save_plan,
            long_compress_assistant::commands::workflows::workflow_delete_plan,
            long_compress_assistant::commands::workflows::workflow_save_run,
            long_compress_assistant::commands::workflows::workflow_begin_directory,
            long_compress_assistant::commands::workflows::workflow_collect,
            long_compress_assistant::commands::workflows::workflow_children,
            long_compress_assistant::commands::workflows::workflow_cancel_inputs,
            long_compress_assistant::commands::archive_library::library_organization,
            long_compress_assistant::commands::archive_library::library_organize,
            long_compress_assistant::commands::archive_library::library_save_search,
            long_compress_assistant::commands::archive_library::library_delete_search,
            long_compress_assistant::commands::archive_library::library_selection,
            long_compress_assistant::commands::archive_library::library_sources,
            long_compress_assistant::commands::archive_library::library_add,
            long_compress_assistant::commands::archive_library::library_remove,
            long_compress_assistant::commands::archive_library::library_index,
            long_compress_assistant::commands::archive_library::library_search,
            long_compress_assistant::commands::archive_library::library_check,
            long_compress_assistant::commands::archive_library::library_cancel,
            long_compress_assistant::commands::archive_library::library_scan,
            long_compress_assistant::commands::compression::inspect_zip_edit,
            long_compress_assistant::commands::compression::check_zip_edit_inputs,
            long_compress_assistant::commands::compression::load_zip_edit_drafts,
            long_compress_assistant::commands::compression::save_zip_edit_drafts,
            long_compress_assistant::commands::compression::zip_edit_task_receipt,
            long_compress_assistant::commands::compression::prepare_zip_edit_inputs,
            long_compress_assistant::commands::compression::save_zip_edit,
            long_compress_assistant::commands::compression::convert_archive,
            long_compress_assistant::commands::compression::update_zpaq_archive,
            long_compress_assistant::commands::compression::compress_image_file,
            long_compress_assistant::commands::compression::compress_video_file,
            long_compress_assistant::commands::compression::plan_video_compression_destination,
            long_compress_assistant::commands::compression::plan_image_compression_destination,
            long_compress_assistant::commands::compression::analyze_compression_sources,
            long_compress_assistant::commands::compression::cancel_compression_analysis,
            long_compress_assistant::commands::compression::diagnose_archive,
            long_compress_assistant::commands::compression::cancel_archive_diagnosis,
            long_compress_assistant::commands::compression::cancel_zip_repair,
            long_compress_assistant::commands::compression::cancel_compression,
            long_compress_assistant::commands::compression::cancel_tasks_and_wait,
            long_compress_assistant::commands::compression::pause_archive_task,
            long_compress_assistant::commands::compression::resume_archive_task,
            long_compress_assistant::commands::compression::pause_archive_tasks,
            long_compress_assistant::commands::compression::resume_archive_tasks,
            long_compress_assistant::commands::compression::desktop_e2e_run_cancellable_task,
            long_compress_assistant::commands::compression::check_rar_compression_support,
            long_compress_assistant::commands::compression::get_archive_engine_capabilities,
            long_compress_assistant::commands::compression::install_winrar_with_winget,
            long_compress_assistant::commands::compression::open_rar_download_page,
            long_compress_assistant::commands::compression::list_archive_contents,
            long_compress_assistant::commands::compression::browse_archive,
            long_compress_assistant::commands::compression::preview_zip_names,
            long_compress_assistant::commands::compression::compare_zpaq_snapshots,
            long_compress_assistant::commands::compression::check_zpaq_snapshot_catalog,
            long_compress_assistant::commands::compression::zpaq_snapshot_catalog_id,
            long_compress_assistant::commands::compression::read_zpaq_retrieval_result,
            long_compress_assistant::commands::compression::cancel_archive_browse,
            long_compress_assistant::commands::compression::preview_archive_image,
            long_compress_assistant::commands::compression::read_archive_image,
            long_compress_assistant::commands::compression::check_image_reader_source,
            long_compress_assistant::commands::compression::preview_archive_text,
            long_compress_assistant::commands::compression::materialize_nested_archive,
            long_compress_assistant::commands::compression::open_archive_entry,
            long_compress_assistant::commands::compression::copy_archive_entries,
            long_compress_assistant::commands::compression::test_archive_integrity,
            long_compress_assistant::commands::compression::repair_zip,
            long_compress_assistant::commands::compression::scan_lzop_recovery,
            long_compress_assistant::commands::compression::recover_lzop_members,
            long_compress_assistant::commands::compression::repair_rar,
            long_compress_assistant::commands::compression::create_rar_recovery_volumes,
            long_compress_assistant::commands::compression::group_archive_diagnosis_sources,
            long_compress_assistant::commands::compression::repair_archive_batch_item,
            long_compress_assistant::commands::file::list_files,
            long_compress_assistant::commands::file::get_file_info,
            long_compress_assistant::commands::file::authorize_image_preview,
            long_compress_assistant::commands::file::path_exists,
            long_compress_assistant::commands::file::read_text_file,
            long_compress_assistant::commands::file::write_text_file,
            long_compress_assistant::commands::file::validate_wordlists,
            long_compress_assistant::commands::file_manager::file_manager_locations,
            long_compress_assistant::commands::file_manager::file_manager_copy,
            long_compress_assistant::commands::file_manager::file_manager_move,
            long_compress_assistant::commands::file_manager::file_manager_rename,
            long_compress_assistant::commands::file_manager::file_manager_create_directory,
            long_compress_assistant::commands::file_manager::file_manager_recycle,
            long_compress_assistant::commands::file_manager::file_manager_properties,
            long_compress_assistant::commands::file_manager::file_manager_preview_text,
            long_compress_assistant::commands::file_manager::file_manager_preview_image,
            long_compress_assistant::commands::system::get_system_info,
            long_compress_assistant::commands::system::get_resource_usage,
            long_compress_assistant::commands::system::get_disk_space,
            long_compress_assistant::commands::system::preflight_operation_resources,
            long_compress_assistant::commands::system::get_app_version,
            long_compress_assistant::commands::system::set_auto_start,
            long_compress_assistant::commands::system::check_auto_start,
            long_compress_assistant::commands::system::load_app_settings,
            long_compress_assistant::commands::system::take_archive_opening_reminder,
            long_compress_assistant::commands::system::save_app_settings,
            long_compress_assistant::commands::system::start_native_window_drag,
            long_compress_assistant::commands::system::start_native_window_resize,
            long_compress_assistant::commands::video_engine::preflight_video_engine,
            long_compress_assistant::commands::video_engine::probe_video_input,
            long_compress_assistant::commands::video_engine::plan_video_compression,
            long_compress_assistant::commands::pdf_engine::preflight_pdf_engine,
            long_compress_assistant::commands::pdf_engine::analyze_pdf_input,
            long_compress_assistant::commands::pdf_engine::plan_pdf_optimization_destination,
            long_compress_assistant::commands::pdf_engine::compress_pdf_file,
            long_compress_assistant::commands::system_integration::open_in_explorer,
            long_compress_assistant::commands::system_integration::open_video_output_with_default_application,
            long_compress_assistant::commands::system_integration::open_pdf_output_with_default_application,
            long_compress_assistant::commands::system_integration::register_context_menu,
            long_compress_assistant::commands::system_integration::unregister_context_menu,
            long_compress_assistant::commands::system_integration::is_context_menu_registered,
            long_compress_assistant::commands::system_integration::context_menu_location,
            long_compress_assistant::commands::system_integration::archive_file_associations,
            long_compress_assistant::commands::system_integration::configure_archive_file_associations,
            long_compress_assistant::commands::system_integration::open_default_archive_apps,
            long_compress_assistant::commands::system_integration::set_close_to_tray,
            long_compress_assistant::commands::system_integration::portable_close_ready,
            long_compress_assistant::commands::system_integration::request_window_close,
            long_compress_assistant::commands::system_integration::hide_to_tray,
            long_compress_assistant::commands::system_integration::set_background_activity,
            long_compress_assistant::system_integration::tray_idle::set_tray_idle,
            long_compress_assistant::commands::system_integration::set_has_active_tasks,
            long_compress_assistant::commands::system_integration::desktop_e2e_get_behavior_state,
            long_compress_assistant::commands::system_integration::desktop_e2e_request_exit_confirmation,
            long_compress_assistant::commands::system_integration::desktop_e2e_hide_window,
            long_compress_assistant::commands::system_integration::exit_app,
            long_compress_assistant::commands::system_integration::take_pending_context_actions,
            long_compress_assistant::commands::encrypted_password::ensure_encrypted_password_service,
            long_compress_assistant::commands::encrypted_password::list_encrypted_passwords,
            long_compress_assistant::commands::encrypted_password::increment_encrypted_password_use_count,
            long_compress_assistant::commands::encrypted_password::add_encrypted_password,
            long_compress_assistant::commands::encrypted_password::delete_encrypted_password,
            long_compress_assistant::commands::encrypted_password::update_encrypted_password,
            long_compress_assistant::commands::encrypted_password::search_encrypted_passwords,
            long_compress_assistant::commands::encrypted_password::is_encrypted_password_service_unlocked,
            long_compress_assistant::commands::encrypted_password::clear_encrypted_passwords,
            long_compress_assistant::commands::encrypted_password::list_password_groups,
            long_compress_assistant::commands::encrypted_password::export_passwords_command,
            long_compress_assistant::commands::encrypted_password::import_passwords_command,
            long_compress_assistant::commands::encrypted_password::review_password_backup,
            long_compress_assistant::commands::compression_profile::get_compression_profiles,
            long_compress_assistant::commands::compression_profile::get_compression_profile,
            long_compress_assistant::commands::compression_profile::create_compression_profile,
            long_compress_assistant::commands::compression_profile::update_compression_profile,
            long_compress_assistant::commands::compression_profile::delete_compression_profile,
            long_compress_assistant::commands::compression_profile::reorder_compression_profiles,
            long_compress_assistant::commands::compression_profile::apply_compression_profile,
            long_compress_assistant::commands::compression_profile::suggest_compression_profile,
            long_compress_assistant::commands::compression_profile::export_task_template,
            long_compress_assistant::commands::compression_profile::preview_task_template,
            long_compress_assistant::commands::compression_profile::import_task_template,
            long_compress_assistant::commands::compression_profile::plan_task_template_draft,
            long_compress_assistant::commands::compression_profile::preview_task_template_watch_folder,
            long_compress_assistant::commands::watch_folder::list_task_template_watch_folders,
            long_compress_assistant::commands::watch_folder::create_task_template_watch_folder,
            long_compress_assistant::commands::watch_folder::set_task_template_watch_folder_status,
            long_compress_assistant::commands::watch_folder::delete_task_template_watch_folder,
            long_compress_assistant::commands::watch_folder::list_pending_task_template_watch_batches,
            long_compress_assistant::commands::watch_folder::acknowledge_task_template_watch_batch,
            long_compress_assistant::commands::decompression_profile::get_all_decompression_profiles,
            long_compress_assistant::commands::decompression_profile::get_decompression_profile_by_id,
            long_compress_assistant::commands::decompression_profile::create_decompression_profile,
            long_compress_assistant::commands::decompression_profile::update_decompression_profile,
            long_compress_assistant::commands::decompression_profile::delete_decompression_profile,
            long_compress_assistant::commands::decompression_profile::update_decompression_profile_stats,
            long_compress_assistant::commands::file_integrity::calculate_checksum,
            long_compress_assistant::commands::file_integrity::changed_input_paths,
            long_compress_assistant::commands::file_integrity::calculate_checksum_batch,
            long_compress_assistant::commands::file_integrity::cancel_checksum_operation,
            long_compress_assistant::commands::file_integrity::export_checksum_file,
            long_compress_assistant::commands::file_integrity::verify_checksum_file,
            long_compress_assistant::commands::password_generator::generate_password,
            long_compress_assistant::commands::password_generator::generate_memorable_password,
            long_compress_assistant::commands::password_generator::generate_pin,
            long_compress_assistant::commands::archive_helpers::detect_split_archive,
            long_compress_assistant::commands::archive_helpers::suggest_zpaq_multipart,
            long_compress_assistant::commands::archive_helpers::confirm_zpaq_multipart,
            long_compress_assistant::commands::archive_helpers::zpaq_multipart_details,
            long_compress_assistant::commands::archive_helpers::preview_extraction_output,
            long_compress_assistant::commands::archive_helpers::inspect_extraction_destination,
            long_compress_assistant::commands::archive_helpers::get_dictionary_passwords,
            long_compress_assistant::commands::task_history::save_task_history,
            long_compress_assistant::commands::task_history::list_task_history,
            long_compress_assistant::commands::task_history::list_task_history_page,
            long_compress_assistant::commands::task_history::get_task_history_logs,
            long_compress_assistant::commands::task_history::delete_task_history,
            long_compress_assistant::commands::task_history::preview_task_history_clear,
            long_compress_assistant::commands::task_history::clear_task_history
        ])
        .run(context)
        .expect("error while running tauri application");
}

#[cfg(all(test, feature = "portable-preview", not(feature = "desktop-e2e")))]
mod portable_probe;

#[cfg(test)]
mod tests {
    use super::{is_auto_start_activation, parse_context_action};
    #[test]
    fn archive_opening_keeps_windows_and_explicit_extraction_distinct() {
        let path = std::env::temp_dir().join("中文 空格.zip").to_string_lossy().into_owned();
        for args in [vec!["app.exe".into(), path.clone()],vec!["app.exe".into(),"--open-archive".into(),path.clone()]] {
            let action=parse_context_action(&args).unwrap();assert_eq!(action.action,"context-system-open");assert_eq!(action.files,vec![path.clone()]);
        }
        assert_eq!(parse_context_action(&["app.exe".into(),"--extract-choose".into(),path.clone()]).unwrap().action,"context-extract-choose");
        assert_eq!(parse_context_action(&["app.exe".into(),"--extract-here".into(),path.clone()]).unwrap().action,"context-extract-here");
        assert!(parse_context_action(&["app.exe".into(),"--autostart".into(),path]).is_none());
        assert!(parse_context_action(&["app.exe".into(),"--unknown".into()]).is_none());
    }

    #[test]
    fn only_the_dedicated_flag_is_treated_as_logon_activation() {
        assert_eq!(is_auto_start_activation(&[
            "Long解压.exe".to_string(),
            "--autostart".to_string(),
        ]), !cfg!(all(feature = "portable-preview", not(feature = "desktop-e2e"))));
        assert!(!is_auto_start_activation(&[
            "Long解压.exe".to_string(),
            "--quick-pack".to_string(),
            "archive".to_string(),
        ]));
    }
}

#[cfg(test)]
mod explorer_checksum_1528_tests {
    use super::parse_context_action;
    #[test]
    fn explorer_checksum_1528_preserves_multiselect_and_chinese_paths() {
        for (flag, action) in [("--checksum-create", "context-checksum-create"), ("--checksum-verify", "context-checksum-verify")] {
            let args = vec!["app.exe", flag, r"C:\中文 空格\甲.sha256", r"D:\乙.md5", "%1", "--other"].into_iter().map(String::from).collect::<Vec<_>>();
            let parsed = parse_context_action(&args).unwrap();
            assert_eq!(parsed.action, action);
            assert_eq!(parsed.files, vec![r"C:\中文 空格\甲.sha256", r"D:\乙.md5"]);
        }
    }
}

#[cfg(test)]
mod explorer1740_tests {
    #[test]
    fn explorer1740_command_line_keeps_all_selected_paths() {
        for (flag,action) in [("--image-compress","context-image-compress"),("--image-webp","context-image-webp"),("--image-resize","context-image-resize"),("--compress-encrypted","context-compress-encrypted"),("--compress-split","context-compress-split")] {
            let args=vec!["app.exe",flag,r"C:\中文 空格\第一张.PNG",r"D:\second.webp"].into_iter().map(String::from).collect::<Vec<_>>();let parsed=super::parse_context_action(&args).unwrap();assert_eq!(parsed.action,action);assert_eq!(parsed.files,args[2..]);
        }
    }
}

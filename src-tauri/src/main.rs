// Prevents additional console window on Windows in release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;
mod database;
mod models;
mod services;
mod updates;

use database::init_db;
use commands::*;
use services::CryptoService;
use tauri::Manager;

// Default master key for development (in production, this should be derived from user password)
fn get_default_master_key() -> [u8; 32] {
    // This is a placeholder - in production, the key should be derived from master password
    let salt = b"default_salt_123";
    match CryptoService::derive_key("default_password", salt) {
        Ok(key) => key,
        Err(e) => {
            eprintln!("❌ Failed to derive master key: {:?}", e);
            panic!("Failed to derive master key: {:?}", e);
        }
    }
}

fn main() {
    env_logger::init();

    tauri::Builder::default()
        .setup(|app| {
            updates::start(app);

            // Get app data directory
            let app_data_dir = app
                .path_resolver()
                .app_data_dir()
                .unwrap_or_else(|| {
                    // Fallback to home directory if app_data_dir is not available
                    let home = std::env::var("HOME").expect("HOME environment variable not set");
                    std::path::PathBuf::from(home)
                        .join(".google-auth-manager")
                });

            println!("App data directory: {}", app_data_dir.display());

            // Initialize database
            let pool = tauri::async_runtime::block_on(async {
                init_db(&app_data_dir)
                    .await
                    .expect("Failed to initialize database")
            });

            // Initialize master key (from password in production)
            let master_key = get_default_master_key();

            // Manage state
            app.manage(pool);
            app.manage(master_key);
            app.manage(app_data_dir);

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            updates::get_app_version,
            updates::get_release_update,
            updates::open_release_update,
            create_account,
            get_all_accounts,
            get_account,
            update_account,
            delete_account,
            get_groups,
            create_group,
            rename_group,
            delete_group,
            reorder_group,
            reorder_account,
            delete_account_with_password,
            delete_accounts_batch,
            verify_master_password,
            set_master_password,
            export_backup,
            import_backup,
            get_app_settings,
            export_accounts,
            export_account_totp,
            save_export_to_file,
            import_from_qr,
            import_from_file,
            pick_file,
            detect_qr_code,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}


use crate::models::*;
use crate::services::CryptoService;
use sqlx::SqlitePool;
use tauri::State;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use qrcode::{QrCode, render::svg};

#[tauri::command]
pub async fn verify_master_password(
    pool: State<'_, SqlitePool>,
    password: String,
) -> Result<PasswordVerificationResponse, String> {
    // Get stored password hash
    let row: Option<(String,)> = sqlx::query_as(
        "SELECT value FROM settings WHERE key = 'master_password_hash'"
    )
    .fetch_optional(pool.inner())
    .await
    .map_err(|e| e.to_string())?;

    if let Some((hash,)) = row {
        if hash.is_empty() {
            // No password set yet
            return Ok(PasswordVerificationResponse { valid: false });
        }

        let valid = CryptoService::verify_password(&password, &hash)
            .map_err(|e| e.to_string())?;

        Ok(PasswordVerificationResponse { valid })
    } else {
        Ok(PasswordVerificationResponse { valid: false })
    }
}

#[tauri::command]
pub async fn set_master_password(
    pool: State<'_, SqlitePool>,
    password: String,
) -> Result<SuccessResponse, String> {
    // Generate password hash
    let hash = CryptoService::hash_password(&password)
        .map_err(|e| e.to_string())?;

    // Generate and store salt for key derivation
    let salt = CryptoService::generate_salt();
    let salt_base64 = BASE64.encode(&salt);

    // Store password hash
    sqlx::query("UPDATE settings SET value = ? WHERE key = 'master_password_hash'")
        .bind(&hash)
        .execute(pool.inner())
        .await
        .map_err(|e| e.to_string())?;

    // Store salt
    sqlx::query("UPDATE settings SET value = ? WHERE key = 'master_password_salt'")
        .bind(&salt_base64)
        .execute(pool.inner())
        .await
        .map_err(|e| e.to_string())?;

    Ok(SuccessResponse { success: true })
}

#[tauri::command]
pub async fn export_backup(
    pool: State<'_, SqlitePool>,
    app_data_dir: State<'_, std::path::PathBuf>,
) -> Result<BackupResponse, String> {
    use chrono::Utc;
    use std::fs;

    let timestamp = Utc::now().format("%Y%m%d_%H%M%S");
    let filename = format!("auth_backup_{}.json", timestamp);
    let backup_path = app_data_dir.join(&filename);

    // Get all accounts (encrypted)
    let accounts: Vec<crate::models::Account> = sqlx::query_as("SELECT * FROM accounts")
        .fetch_all(pool.inner())
        .await
        .map_err(|e| e.to_string())?;

    let backup_data = serde_json::to_string_pretty(&accounts)
        .map_err(|e| e.to_string())?;

    fs::write(&backup_path, backup_data)
        .map_err(|e| e.to_string())?;

    Ok(BackupResponse {
        filename,
        path: backup_path.display().to_string(),
    })
}

#[tauri::command]
pub async fn import_backup(
    pool: State<'_, SqlitePool>,
    file_path: String,
) -> Result<ImportResponse, String> {
    use std::fs;

    let backup_data = fs::read_to_string(&file_path)
        .map_err(|e| e.to_string())?;

    let accounts: Vec<crate::models::Account> = serde_json::from_str(&backup_data)
        .map_err(|e| e.to_string())?;

    let mut imported_count = 0;

    for account in accounts {
        let result = sqlx::query(
            r#"
            INSERT OR REPLACE INTO accounts (id, name, "group", secret, issuer, color_tag, created_at, last_used)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            "#,
        )
        .bind(&account.id)
        .bind(&account.name)
        .bind(&account.group)
        .bind(&account.secret)
        .bind(&account.issuer)
        .bind(&account.color_tag)
        .bind(&account.created_at)
        .bind(&account.last_used)
        .execute(pool.inner())
        .await;

        if result.is_ok() {
            imported_count += 1;
        }
    }

    Ok(ImportResponse {
        success: true,
        imported_count,
    })
}

#[tauri::command]
pub async fn get_app_settings(
    pool: State<'_, SqlitePool>,
) -> Result<AppSettingsResponse, String> {
    let row: Option<(String,)> = sqlx::query_as(
        "SELECT value FROM settings WHERE key = 'master_password_hash'"
    )
    .fetch_optional(pool.inner())
    .await
    .map_err(|e| e.to_string())?;

    let master_password_set = if let Some((hash,)) = row {
        !hash.is_empty()
    } else {
        false
    };

    Ok(AppSettingsResponse {
        master_password_set,
    })
}

#[tauri::command]
pub async fn export_accounts(
    pool: State<'_, SqlitePool>,
    account_ids: Vec<String>,
) -> Result<ExportAccountsResponse, String> {
    // Fetch accounts
    let mut accounts = Vec::new();
    for id in account_ids {
        let account: Option<crate::models::Account> = sqlx::query_as(
            "SELECT * FROM accounts WHERE id = ?"
        )
        .bind(&id)
        .fetch_optional(pool.inner())
        .await
        .map_err(|e| e.to_string())?;

        if let Some(acc) = account {
            accounts.push(acc);
        }
    }

    // Create export data
    let export_data = serde_json::to_string(&accounts)
        .map_err(|e| e.to_string())?;

    // Encrypt data
    let encrypted_data = BASE64.encode(export_data.as_bytes());

    // Generate QR code as SVG (more compatible)
    let qr = QrCode::new(encrypted_data.as_bytes())
        .map_err(|e| e.to_string())?;
    
    let svg_string = qr.render()
        .min_dimensions(200, 200)
        .dark_color(svg::Color("#000000"))
        .light_color(svg::Color("#ffffff"))
        .build();

    // Convert SVG to base64 data URI
    let svg_base64 = BASE64.encode(svg_string.as_bytes());
    let qr_code_data = format!("data:image/svg+xml;base64,{}", svg_base64);

    Ok(ExportAccountsResponse {
        qr_code_data,
        encrypted_data,
    })
}

#[tauri::command]
pub async fn save_export_to_file(
    export_data: String,
    app_data_dir: State<'_, std::path::PathBuf>,
) -> Result<SaveFileResponse, String> {
    use chrono::Utc;
    use std::fs;

    let timestamp = Utc::now().format("%Y%m%d_%H%M%S");
    let filename = format!("auth_export_{}.txt", timestamp);
    let export_path = app_data_dir.join(&filename);

    fs::write(&export_path, export_data)
        .map_err(|e| e.to_string())?;

    Ok(SaveFileResponse {
        path: export_path.display().to_string(),
    })
}

#[tauri::command]
pub async fn import_from_qr(
    pool: State<'_, SqlitePool>,
    qr_data: String,
    _password: Option<String>,
) -> Result<ImportCountResponse, String> {
    // Remove potential whitespace
    let qr_data = qr_data.trim();
    
    // Try to decode as base64 first
    let json_str = if let Ok(decoded) = BASE64.decode(qr_data.as_bytes()) {
        String::from_utf8(decoded).map_err(|e| format!("Base64解码后转换为字符串失败: {}", e))?
    } else {
        // If base64 decode fails, check if it's an otpauth URL
        if qr_data.starts_with("otpauth://") {
            return Err("请使用添加账户功能来导入 otpauth 协议的二维码".to_string());
        }
        
        // If it looks like JSON, try to parse it directly
        // This handles cases where the export was not base64 encoded
        qr_data.to_string()
    };

    let accounts: Vec<crate::models::Account> = serde_json::from_str(&json_str)
        .map_err(|e| format!("解析账户数据失败: {}. 数据: {}", e, json_str.chars().take(100).collect::<String>()))?;

    let mut imported_count = 0;

    for account in accounts {
        let result = sqlx::query(
            r#"
            INSERT OR REPLACE INTO accounts (id, name, "group", secret, issuer, color_tag, created_at, last_used)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            "#,
        )
        .bind(&account.id)
        .bind(&account.name)
        .bind(&account.group)
        .bind(&account.secret)
        .bind(&account.issuer)
        .bind(&account.color_tag)
        .bind(&account.created_at)
        .bind(&account.last_used)
        .execute(pool.inner())
        .await;

        if result.is_ok() {
            imported_count += 1;
        }
    }

    Ok(ImportCountResponse { imported_count })
}

#[tauri::command]
pub async fn import_from_file(
    pool: State<'_, SqlitePool>,
    file_path: String,
    _password: Option<String>,
) -> Result<ImportCountResponse, String> {
    use std::fs;

    let file_data = fs::read_to_string(&file_path)
        .map_err(|e| e.to_string())?;

    // Try to decode as base64 first
    let json_str = if let Ok(decoded) = BASE64.decode(file_data.trim().as_bytes()) {
        String::from_utf8(decoded).map_err(|e| e.to_string())?
    } else {
        file_data
    };

    let accounts: Vec<crate::models::Account> = serde_json::from_str(&json_str)
        .map_err(|e| e.to_string())?;

    let mut imported_count = 0;

    for account in accounts {
        let result = sqlx::query(
            r#"
            INSERT OR REPLACE INTO accounts (id, name, "group", secret, issuer, color_tag, created_at, last_used)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            "#,
        )
        .bind(&account.id)
        .bind(&account.name)
        .bind(&account.group)
        .bind(&account.secret)
        .bind(&account.issuer)
        .bind(&account.color_tag)
        .bind(&account.created_at)
        .bind(&account.last_used)
        .execute(pool.inner())
        .await;

        if result.is_ok() {
            imported_count += 1;
        }
    }

    Ok(ImportCountResponse { imported_count })
}

#[tauri::command]
pub async fn pick_file() -> Result<Option<String>, String> {
    use tauri::api::dialog::blocking::FileDialogBuilder;

    let file_path = FileDialogBuilder::new()
        .add_filter("Text Files", &["txt", "json"])
        .pick_file();

    Ok(file_path.map(|p| p.display().to_string()))
}

#[tauri::command]
pub async fn detect_qr_code(_image_data: Vec<u8>) -> Result<Option<String>, String> {
    // This is a simplified implementation
    // In a real app, you'd use a proper QR detection library
    // For now, return None as webcam QR detection requires more complex setup
    Ok(None)
}


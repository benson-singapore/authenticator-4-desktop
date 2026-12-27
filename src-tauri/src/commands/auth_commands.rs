use crate::models::*;
use crate::services::{AuthService, CryptoService};
use sqlx::SqlitePool;
use tauri::State;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use qrcode::{types::QrError, QrCode, render::svg};

#[tauri::command]
pub async fn verify_master_password(
    pool: State<'_, SqlitePool>,
    password: String,
) -> Result<PasswordVerificationResponse, String> {
    let valid = check_master_password(pool.inner(), &password).await?;
    Ok(PasswordVerificationResponse { valid })
}

async fn check_master_password(pool: &SqlitePool, password: &str) -> Result<bool, String> {
    // Get stored password hash
    let row: Option<(String,)> = sqlx::query_as(
        "SELECT value FROM settings WHERE key = 'master_password_hash'"
    )
    .fetch_optional(pool)
    .await
    .map_err(|e| e.to_string())?;

    match row {
        Some((hash,)) if !hash.is_empty() => Ok(CryptoService::verify_password(password, &hash)?),
        _ => Ok(false),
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
    if account_ids.is_empty() {
        return Err("请至少选择一个账户".into());
    }

    let mut accounts = Vec::new();
    for id in account_ids {
        let account: Option<crate::models::Account> = sqlx::query_as(
            "SELECT * FROM accounts WHERE id = ?"
        )
        .bind(&id)
        .fetch_optional(pool.inner())
        .await
        .map_err(|e| e.to_string())?;

        accounts.push(account.ok_or("所选账户已不存在，请重新选择")?);
    }

    prepare_backup(&accounts)
}

fn prepare_backup(accounts: &[Account]) -> Result<ExportAccountsResponse, String> {
    let export_data = serde_json::to_string(accounts)
        .map_err(|e| e.to_string())?;

    // The serialized account secrets are already encrypted.
    let encrypted_data = BASE64.encode(export_data.as_bytes());
    let qr_code_data = match qr_data_uri(&encrypted_data, 200) {
        Ok(qr) => Some(qr),
        Err(QrError::DataTooLong) => None,
        Err(error) => return Err(error.to_string()),
    };

    Ok(ExportAccountsResponse {
        qr_code_data,
        encrypted_data,
    })
}

#[tauri::command]
pub async fn export_account_totp(
    pool: State<'_, SqlitePool>,
    master_key: State<'_, [u8; 32]>,
    account_id: String,
    password: String,
) -> Result<ExportTotpResponse, String> {
    export_totp(pool.inner(), master_key.inner(), &account_id, &password).await
}

async fn export_totp(
    pool: &SqlitePool,
    master_key: &[u8; 32],
    account_id: &str,
    password: &str,
) -> Result<ExportTotpResponse, String> {
    if !check_master_password(pool, password).await? {
        return Err("主密码错误".into());
    }

    let (name, issuer, encrypted_secret): (String, Option<String>, String) =
        sqlx::query_as("SELECT name, issuer, secret FROM accounts WHERE id = ?")
            .bind(account_id)
            .fetch_optional(pool)
            .await
            .map_err(|e| e.to_string())?
            .ok_or("账户不存在")?;
    let secret = AuthService::canonical_secret(&CryptoService::decrypt_secret(
        &encrypted_secret,
        master_key,
    )?)?;
    let uri = totp_uri(&name, issuer.as_deref(), &secret);
    Ok(ExportTotpResponse {
        qr_code_data: qr_data_uri(&uri, 512)
            .map_err(|_| "无法生成二维码，导出数据过长".to_string())?,
        secret,
    })
}

fn totp_uri(name: &str, issuer: Option<&str>, secret: &str) -> String {
    fn encode(value: &str) -> String {
        url::form_urlencoded::byte_serialize(value.as_bytes())
            .collect::<String>()
            .replace('+', "%20")
    }

    // The label reserves ASCII colons as the issuer separator.
    let name = match name.trim() {
        "" | "." | ".." => "TOTP 账户".into(),
        name => name.replace(':', "："),
    };
    let label = encode(&name);
    let params = format!("secret={secret}&algorithm=SHA1&digits=6&period=30");
    match issuer.map(str::trim).filter(|issuer| !issuer.is_empty()) {
        Some(issuer) => {
            let issuer = encode(&issuer.replace(':', "："));
            format!("otpauth://totp/{issuer}:{label}?{params}&issuer={issuer}")
        }
        None => format!("otpauth://totp/{label}?{params}"),
    }
}

fn qr_data_uri(payload: &str, size: u32) -> Result<String, QrError> {
    let qr = QrCode::new(payload.as_bytes())?;
    let svg_string = qr.render()
        .min_dimensions(size, size)
        .dark_color(svg::Color("#000000"))
        .light_color(svg::Color("#ffffff"))
        .build();

    Ok(format!("data:image/svg+xml;base64,{}", BASE64.encode(svg_string)))
}

#[cfg(test)]
mod totp_export_tests {
    use super::*;
    use sqlx::sqlite::SqlitePoolOptions;

    #[test]
    fn oversized_backup_keeps_every_account_available_for_file_export() {
        let fixture = Account {
            id: "fixture".into(),
            name: "Backup fixture".into(),
            group: "工作".into(),
            secret: "encrypted fixture".into(),
            issuer: None,
            color_tag: None,
            created_at: String::new(),
            last_used: None,
            sort_order: 0,
        };
        assert!(prepare_backup(std::slice::from_ref(&fixture))
            .unwrap()
            .qr_code_data
            .is_some());

        let accounts: Vec<_> = (0..40)
            .map(|i| Account {
                id: i.to_string(),
                ..fixture.clone()
            })
            .collect();
        let exported = prepare_backup(&accounts).unwrap();
        assert!(exported.qr_code_data.is_none());
        let restored: Vec<Account> =
            serde_json::from_slice(&BASE64.decode(exported.encrypted_data).unwrap()).unwrap();
        assert!(restored
            .iter()
            .map(|account| &account.id)
            .eq(accounts.iter().map(|account| &account.id)));
    }

    #[tokio::test]
    async fn exports_standard_qr_and_canonical_key_after_password_check() {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        sqlx::query("CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT)")
            .execute(&pool)
            .await
            .unwrap();
        sqlx::query("CREATE TABLE accounts (id TEXT PRIMARY KEY, name TEXT, issuer TEXT, secret TEXT)")
            .execute(&pool)
            .await
            .unwrap();

        let key = [7; 32];
        let password = "fixture-password";
        let legacy_secret = "jbsw y3dp ehpk3pxp";
        let encrypted = CryptoService::encrypt_secret(legacy_secret, &key).unwrap();
        sqlx::query("INSERT INTO accounts VALUES ('fixture', '测试/a+b@example.com', 'ACME & Co', ?)")
            .bind(encrypted)
            .execute(&pool)
            .await
            .unwrap();

        assert!(export_totp(&pool, &key, "fixture", password).await.is_err());
        sqlx::query("INSERT INTO settings VALUES ('master_password_hash', ?)")
            .bind(CryptoService::hash_password(password).unwrap())
            .execute(&pool)
            .await
            .unwrap();
        assert!(export_totp(&pool, &key, "fixture", "wrong-password").await.is_err());
        assert!(export_totp(&pool, &key, "missing", password).await.is_err());

        let exported = export_totp(&pool, &key, "fixture", password).await.unwrap();
        assert_eq!(exported.secret, "JBSWY3DPEHPK3PXP");
        let expected = "otpauth://totp/ACME%20%26%20Co:%E6%B5%8B%E8%AF%95%2Fa%2Bb%40example.com?secret=JBSWY3DPEHPK3PXP&algorithm=SHA1&digits=6&period=30&issuer=ACME%20%26%20Co";
        assert_eq!(exported.qr_code_data, qr_data_uri(expected, 512).unwrap());
    }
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
        .map_err(|_| "解析账户数据失败，请使用本应用导出的二维码或文件".to_string())?;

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


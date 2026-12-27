use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct AccountResponse {
    pub id: String,
    pub name: String,
    pub group: String,
    pub issuer: Option<String>,
    pub code: String,
    pub remaining_seconds: u32,
    pub color_tag: Option<String>,
    pub created_at: String,
    pub sort_order: i64,
}

#[derive(Debug, Serialize, Deserialize, sqlx::FromRow)]
pub struct Group {
    pub name: String,
    pub count: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct PasswordVerificationResponse {
    pub valid: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SuccessResponse {
    pub success: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BackupResponse {
    pub filename: String,
    pub path: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ImportResponse {
    pub success: bool,
    pub imported_count: usize,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AppSettingsResponse {
    pub master_password_set: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ExportAccountsResponse {
    pub qr_code_data: Option<String>,
    pub encrypted_data: String,
}

#[derive(Serialize)]
pub struct ExportTotpResponse {
    pub qr_code_data: String,
    pub secret: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SaveFileResponse {
    pub path: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ImportCountResponse {
    pub imported_count: usize,
}


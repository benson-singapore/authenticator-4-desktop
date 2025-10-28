use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Account {
    pub id: String,
    pub name: String,
    #[sqlx(rename = "group")]
    pub group: String,
    pub secret: String, // Encrypted secret
    pub issuer: Option<String>,
    pub color_tag: Option<String>,
    pub created_at: String,
    pub last_used: Option<String>,
    pub sort_order: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CreateAccountRequest {
    pub name: String,
    pub group: String,
    pub secret: String, // Base32 encoded secret
    pub issuer: Option<String>,
    pub color_tag: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct UpdateAccountRequest {
    pub name: Option<String>,
    pub group: Option<String>,
    pub issuer: Option<String>,
    pub color_tag: Option<String>,
}


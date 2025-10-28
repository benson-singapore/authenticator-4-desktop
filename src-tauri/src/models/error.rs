use thiserror::Error;

#[derive(Error, Debug)]
pub enum AppError {
    #[error("Database error: {0}")]
    Database(#[from] sqlx::Error),

    #[error("Encryption error: {0}")]
    Encryption(String),

    #[error("TOTP generation error: {0}")]
    TotpError(String),

    #[error("Invalid secret key")]
    InvalidSecret,

    #[error("Account not found")]
    AccountNotFound,

    #[error("Group not found")]
    GroupNotFound,

    #[error("Invalid password")]
    InvalidPassword,

    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),

    #[error("Serialization error: {0}")]
    Serialization(#[from] serde_json::Error),

    #[error("Other error: {0}")]
    Other(String),
}

impl From<AppError> for String {
    fn from(error: AppError) -> Self {
        error.to_string()
    }
}


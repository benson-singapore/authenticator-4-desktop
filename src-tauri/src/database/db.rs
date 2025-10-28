use sqlx::sqlite::{SqlitePool, SqlitePoolOptions};
use std::path::PathBuf;
use crate::models::AppError;

pub async fn init_db(app_data_dir: &PathBuf) -> Result<SqlitePool, AppError> {
    // Create app data directory if it doesn't exist
    std::fs::create_dir_all(app_data_dir)
        .map_err(|e| AppError::Other(format!("Failed to create app data directory: {}", e)))?;

    let db_path = app_data_dir.join("database.db");
    let database_url = format!("sqlite://{}?mode=rwc", db_path.display());

    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect(&database_url)
        .await?;

    // Run migrations
    run_migrations(&pool).await?;

    Ok(pool)
}

async fn run_migrations(pool: &SqlitePool) -> Result<(), AppError> {
    // Create accounts table
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS accounts (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            "group" TEXT NOT NULL,
            secret TEXT NOT NULL,
            issuer TEXT,
            color_tag TEXT,
            created_at TEXT NOT NULL,
            last_used TEXT,
            sort_order INTEGER NOT NULL DEFAULT 0
        )
        "#,
    )
    .execute(pool)
    .await?;

    // Add sort_order column if it doesn't exist (for existing databases)
    sqlx::query(
        r#"
        ALTER TABLE accounts ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0
        "#
    )
    .execute(pool)
    .await
    .ok(); // Ignore error if column already exists

    // Create indexes
    sqlx::query(r#"CREATE INDEX IF NOT EXISTS idx_group ON accounts("group")"#)
        .execute(pool)
        .await?;

    sqlx::query(r#"CREATE INDEX IF NOT EXISTS idx_name ON accounts(name)"#)
        .execute(pool)
        .await?;

    // Create groups table
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS groups (
            name TEXT PRIMARY KEY,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        )
        "#,
    )
    .execute(pool)
    .await?;

    // Insert default group
    sqlx::query(
        r#"
        INSERT OR IGNORE INTO groups (name, sort_order, created_at) VALUES ('默认', 0, datetime('now'))
        "#,
    )
    .execute(pool)
    .await?;

    // Create settings table
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
        "#,
    )
    .execute(pool)
    .await?;

    // Insert default settings if not exists
    sqlx::query(
        r#"
        INSERT OR IGNORE INTO settings (key, value) VALUES
        ('app_version', '0.1.0'),
        ('master_password_hash', ''),
        ('master_password_salt', ''),
        ('last_backup', '')
        "#,
    )
    .execute(pool)
    .await?;

    Ok(())
}


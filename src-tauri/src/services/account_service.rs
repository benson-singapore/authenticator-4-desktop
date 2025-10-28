use crate::models::*;
use crate::services::{AuthService, CryptoService};
use sqlx::SqlitePool;
use uuid::Uuid;
use chrono::Utc;

pub struct AccountService;

impl AccountService {
    /// Create a new account
    pub async fn create_account(
        pool: &SqlitePool,
        req: CreateAccountRequest,
        master_key: &[u8; 32],
    ) -> Result<AccountResponse, AppError> {
        // Encrypt the secret
        let encrypted_secret = CryptoService::encrypt_secret(&req.secret, master_key)?;

        // Get the next sort order
        let next_sort_order: i64 = sqlx::query_scalar("SELECT COALESCE(MAX(sort_order), 0) + 1 FROM accounts")
            .fetch_one(pool)
            .await
            .unwrap_or(0);

        let account = Account {
            id: Uuid::new_v4().to_string(),
            name: req.name.clone(),
            group: req.group.clone(),
            secret: encrypted_secret,
            issuer: req.issuer.clone(),
            color_tag: req.color_tag.clone(),
            created_at: Utc::now().to_rfc3339(),
            last_used: None,
            sort_order: next_sort_order,
        };

        // Save to database
        sqlx::query(
            r#"
            INSERT INTO accounts (id, name, "group", secret, issuer, color_tag, created_at, last_used, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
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
        .bind(&account.sort_order)
        .execute(pool)
        .await?;

        // Generate TOTP code
        let (code, remaining) = AuthService::get_current_totp_with_time(&req.secret)?;

        Ok(AccountResponse {
            id: account.id,
            name: account.name,
            group: account.group,
            issuer: account.issuer,
            code,
            remaining_seconds: remaining,
            color_tag: account.color_tag,
            created_at: account.created_at,
            sort_order: account.sort_order,
        })
    }

    /// Get all accounts with current TOTP codes
    pub async fn get_all_accounts(
        pool: &SqlitePool,
        master_key: &[u8; 32],
    ) -> Result<Vec<AccountResponse>, AppError> {
        let accounts: Vec<Account> = sqlx::query_as("SELECT * FROM accounts ORDER BY \"group\" ASC, sort_order ASC, created_at DESC")
            .fetch_all(pool)
            .await?;

        let mut responses = Vec::new();
        for account in accounts {
            // Decrypt secret
            let decrypted_secret = CryptoService::decrypt_secret(&account.secret, master_key)?;

            // Generate TOTP code
            let (code, remaining) = AuthService::get_current_totp_with_time(&decrypted_secret)?;

            responses.push(AccountResponse {
                id: account.id,
                name: account.name,
                group: account.group,
                issuer: account.issuer,
                code,
                remaining_seconds: remaining,
                color_tag: account.color_tag,
                created_at: account.created_at,
                sort_order: account.sort_order,
            });
        }

        Ok(responses)
    }

    /// Get single account
    pub async fn get_account(
        pool: &SqlitePool,
        account_id: &str,
        master_key: &[u8; 32],
    ) -> Result<AccountResponse, AppError> {
        let account: Account = sqlx::query_as("SELECT * FROM accounts WHERE id = ?")
            .bind(account_id)
            .fetch_optional(pool)
            .await?
            .ok_or(AppError::AccountNotFound)?;

        let decrypted_secret = CryptoService::decrypt_secret(&account.secret, master_key)?;
        let (code, remaining) = AuthService::get_current_totp_with_time(&decrypted_secret)?;

        Ok(AccountResponse {
            id: account.id,
            name: account.name,
            group: account.group,
            issuer: account.issuer,
            code,
            remaining_seconds: remaining,
            color_tag: account.color_tag,
            created_at: account.created_at,
            sort_order: account.sort_order,
        })
    }

    /// Update account
    pub async fn update_account(
        pool: &SqlitePool,
        account_id: &str,
        req: UpdateAccountRequest,
        master_key: &[u8; 32],
    ) -> Result<AccountResponse, AppError> {
        // Check if account exists
        let _: Account = sqlx::query_as("SELECT * FROM accounts WHERE id = ?")
            .bind(account_id)
            .fetch_optional(pool)
            .await?
            .ok_or(AppError::AccountNotFound)?;

        if let Some(name) = &req.name {
            sqlx::query(r#"UPDATE accounts SET name = ? WHERE id = ?"#)
                .bind(name)
                .bind(account_id)
                .execute(pool)
                .await?;
        }

        if let Some(group) = &req.group {
            sqlx::query(r#"UPDATE accounts SET "group" = ? WHERE id = ?"#)
                .bind(group)
                .bind(account_id)
                .execute(pool)
                .await?;
        }

        if let Some(issuer) = &req.issuer {
            sqlx::query(r#"UPDATE accounts SET issuer = ? WHERE id = ?"#)
                .bind(issuer)
                .bind(account_id)
                .execute(pool)
                .await?;
        }

        if let Some(color_tag) = &req.color_tag {
            sqlx::query(r#"UPDATE accounts SET color_tag = ? WHERE id = ?"#)
                .bind(color_tag)
                .bind(account_id)
                .execute(pool)
                .await?;
        }

        Self::get_account(pool, account_id, master_key).await
    }

    /// Delete account
    pub async fn delete_account(pool: &SqlitePool, account_id: &str) -> Result<(), AppError> {
        sqlx::query("DELETE FROM accounts WHERE id = ?")
            .bind(account_id)
            .execute(pool)
            .await?;

        Ok(())
    }

    /// Get all groups with account counts
    pub async fn get_groups(pool: &SqlitePool) -> Result<Vec<Group>, AppError> {
        let groups: Vec<Group> = sqlx::query_as(
            r#"
            SELECT 
                g.name,
                COUNT(a.id) as count
            FROM groups g
            LEFT JOIN accounts a ON g.name = a."group"
            GROUP BY g.name
            ORDER BY g.sort_order, g.name
            "#,
        )
        .fetch_all(pool)
        .await?;

        Ok(groups)
    }
}


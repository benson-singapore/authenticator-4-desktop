use crate::models::*;
use crate::services::AccountService;
use sqlx::SqlitePool;
use tauri::State;

#[tauri::command]
pub async fn create_account(
    pool: State<'_, SqlitePool>,
    master_key: State<'_, [u8; 32]>,
    req: CreateAccountRequest,
) -> Result<AccountResponse, String> {
    AccountService::create_account(&pool, req, &master_key)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_all_accounts(
    pool: State<'_, SqlitePool>,
    master_key: State<'_, [u8; 32]>,
) -> Result<Vec<AccountResponse>, String> {
    AccountService::get_all_accounts(&pool, &master_key)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_account(
    pool: State<'_, SqlitePool>,
    master_key: State<'_, [u8; 32]>,
    account_id: String,
) -> Result<AccountResponse, String> {
    AccountService::get_account(&pool, &account_id, &master_key)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_account(
    pool: State<'_, SqlitePool>,
    master_key: State<'_, [u8; 32]>,
    account_id: String,
    name: Option<String>,
    group: Option<String>,
    issuer: Option<String>,
    color_tag: Option<String>,
) -> Result<AccountResponse, String> {
    let req = UpdateAccountRequest {
        name,
        group,
        issuer,
        color_tag,
    };

    AccountService::update_account(&pool, &account_id, req, &master_key)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_account(
    pool: State<'_, SqlitePool>,
    account_id: String,
) -> Result<(), String> {
    AccountService::delete_account(&pool, &account_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_groups(pool: State<'_, SqlitePool>) -> Result<Vec<Group>, String> {
    AccountService::get_groups(&pool)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn create_group(pool: State<'_, SqlitePool>, name: String) -> Result<(), String> {
    if name.trim().is_empty() {
        return Err("Group name cannot be empty".to_string());
    }
    
    // Get max sort_order
    let max_order: (Option<i64>,) = sqlx::query_as(r#"SELECT MAX(sort_order) FROM groups"#)
        .fetch_one(pool.inner())
        .await
        .map_err(|e| e.to_string())?;
    
    let next_order = max_order.0.unwrap_or(0) + 1;
    
    // Insert into groups table
    sqlx::query(r#"INSERT INTO groups (name, sort_order, created_at) VALUES (?, ?, datetime('now'))"#)
        .bind(name.trim())
        .bind(next_order)
        .execute(pool.inner())
        .await
        .map_err(|e| {
            if e.to_string().contains("UNIQUE constraint failed") {
                "Group already exists".to_string()
            } else {
                e.to_string()
            }
        })?;
    
    Ok(())
}

#[tauri::command]
pub async fn rename_group(
    pool: State<'_, SqlitePool>,
    old_name: String,
    new_name: String,
) -> Result<(), String> {
    rename_group_in_pool(pool.inner(), &old_name, &new_name).await
}

async fn rename_group_in_pool(pool: &SqlitePool, old_name: &str, new_name: &str) -> Result<(), String> {
    if old_name == "默认" { return Err("默认分组不能重命名".to_string()); }
    if new_name.trim().is_empty() {
        return Err("New group name cannot be empty".to_string());
    }
    
    // Rename the group and its accounts together, including empty groups.
    let mut transaction = pool.begin().await.map_err(|e| e.to_string())?;
    let renamed = sqlx::query("UPDATE groups SET name = ? WHERE name = ?")
        .bind(new_name.trim())
        .bind(old_name)
        .execute(&mut *transaction)
        .await
        .map_err(|e| {
            if e.to_string().contains("UNIQUE constraint failed") {
                "分组名称已存在".to_string()
            } else { e.to_string() }
        })?;
    if renamed.rows_affected() == 0 { return Err("分组不存在".to_string()); }
    sqlx::query(r#"UPDATE accounts SET "group" = ? WHERE "group" = ?"#)
        .bind(new_name.trim())
        .bind(old_name)
        .execute(&mut *transaction)
        .await
        .map_err(|e| e.to_string())?;

    transaction.commit().await.map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use sqlx::sqlite::SqlitePoolOptions;

    #[tokio::test]
    async fn rename_groups_keeps_accounts_and_empty_groups_consistent() {
        let pool = SqlitePoolOptions::new().max_connections(1).connect("sqlite::memory:").await.unwrap();
        sqlx::query("CREATE TABLE groups (name TEXT PRIMARY KEY)").execute(&pool).await.unwrap();
        sqlx::query(r#"CREATE TABLE accounts (id TEXT PRIMARY KEY, "group" TEXT)"#).execute(&pool).await.unwrap();
        sqlx::query("INSERT INTO groups VALUES ('默认'), ('empty'), ('source'), ('taken')").execute(&pool).await.unwrap();
        sqlx::query(r#"INSERT INTO accounts VALUES ('fixture', 'source')"#).execute(&pool).await.unwrap();
        rename_group_in_pool(&pool, "empty", "renamed empty").await.unwrap();
        rename_group_in_pool(&pool, "source", "renamed source").await.unwrap();
        let group: String = sqlx::query_scalar(r#"SELECT "group" FROM accounts WHERE id = 'fixture'"#).fetch_one(&pool).await.unwrap();
        assert_eq!(group, "renamed source");
        assert!(rename_group_in_pool(&pool, "renamed source", "taken").await.is_err());
        assert!(rename_group_in_pool(&pool, "默认", "other").await.is_err());
        assert!(rename_group_in_pool(&pool, "missing", "other").await.is_err());
        let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM groups WHERE name IN ('renamed empty', 'renamed source')").fetch_one(&pool).await.unwrap();
        assert_eq!(count, 2);
        let unchanged: String = sqlx::query_scalar(r#"SELECT "group" FROM accounts WHERE id = 'fixture'"#).fetch_one(&pool).await.unwrap();
        assert_eq!(unchanged, "renamed source");
    }
}

#[tauri::command]
pub async fn delete_group(pool: State<'_, SqlitePool>, name: String) -> Result<(), String> {
    // Prevent deleting the default group
    if name == "默认" {
        return Err("Cannot delete the default group".to_string());
    }

    // Move all accounts in this group to "默认" group
    sqlx::query(r#"UPDATE accounts SET "group" = '默认' WHERE "group" = ?"#)
        .bind(&name)
        .execute(pool.inner())
        .await
        .map_err(|e| e.to_string())?;

    // Delete the group from groups table
    sqlx::query(r#"DELETE FROM groups WHERE name = ?"#)
        .bind(&name)
        .execute(pool.inner())
        .await
        .map_err(|e| e.to_string())?;

    Ok(())
}

#[tauri::command]
pub async fn reorder_group(
    pool: State<'_, SqlitePool>,
    name: String,
    direction: String, // "up" or "down"
) -> Result<(), String> {
    // Get current group's sort_order
    let current: Option<(i64,)> = sqlx::query_as(r#"SELECT sort_order FROM groups WHERE name = ?"#)
        .bind(&name)
        .fetch_optional(pool.inner())
        .await
        .map_err(|e| e.to_string())?;
    
    let current_order = match current {
        Some((order,)) => order,
        None => return Err("Group not found".to_string()),
    };
    
    // Find the adjacent group to swap with
    let adjacent: Option<(String, i64)> = if direction == "up" {
        sqlx::query_as(r#"SELECT name, sort_order FROM groups WHERE sort_order < ? ORDER BY sort_order DESC LIMIT 1"#)
            .bind(current_order)
            .fetch_optional(pool.inner())
            .await
            .map_err(|e| e.to_string())?
    } else {
        sqlx::query_as(r#"SELECT name, sort_order FROM groups WHERE sort_order > ? ORDER BY sort_order ASC LIMIT 1"#)
            .bind(current_order)
            .fetch_optional(pool.inner())
            .await
            .map_err(|e| e.to_string())?
    };
    
    if let Some((adjacent_name, adjacent_order)) = adjacent {
        // Swap sort_order values
        sqlx::query(r#"UPDATE groups SET sort_order = ? WHERE name = ?"#)
            .bind(adjacent_order)
            .bind(&name)
            .execute(pool.inner())
            .await
            .map_err(|e| e.to_string())?;
        
        sqlx::query(r#"UPDATE groups SET sort_order = ? WHERE name = ?"#)
            .bind(current_order)
            .bind(&adjacent_name)
            .execute(pool.inner())
            .await
            .map_err(|e| e.to_string())?;
    }
    
    Ok(())
}

#[tauri::command]
pub async fn reorder_account(
    pool: State<'_, SqlitePool>,
    account_id: String,
    direction: String,
) -> Result<SuccessResponse, String> {
    println!("DEBUG: reorder_account called with account_id={}, direction={}", account_id, direction);
    
    // Get current account's group and sort order
    let current_account: Option<(String, i64)> = sqlx::query_as(
        "SELECT \"group\", sort_order FROM accounts WHERE id = ?"
    )
    .bind(&account_id)
    .fetch_optional(pool.inner())
    .await
    .map_err(|e| {
        let err_msg = format!("Database error: {}", e);
        println!("DEBUG: {}", err_msg);
        err_msg
    })?;

    let (current_group, mut current_order) = match current_account {
        Some((group, order)) => {
            println!("DEBUG: Found account in group='{}', sort_order={}", group, order);
            (group, order)
        },
        None => {
            let err_msg = "Account not found".to_string();
            println!("DEBUG: {}", err_msg);
            return Err(err_msg);
        },
    };

    // Normalize sort_order within the current group so it becomes a dense 0..N-1 sequence.
    // This fixes legacy data where many rows may have sort_order = 0 causing no adjacent candidate.
    {
        let rows: Vec<(String, i64, String)> = sqlx::query_as(
            "SELECT id, sort_order, created_at FROM accounts WHERE \"group\" = ? ORDER BY sort_order ASC, created_at ASC"
        )
        .bind(&current_group)
        .fetch_all(pool.inner())
        .await
        .map_err(|e| e.to_string())?;

        for (idx, (id, order, _created_at)) in rows.iter().enumerate() {
            let target = idx as i64;
            if *order != target {
                sqlx::query("UPDATE accounts SET sort_order = ? WHERE id = ?")
                    .bind(target)
                    .bind(id)
                    .execute(pool.inner())
                    .await
                    .map_err(|e| e.to_string())?;
            }
        }

        // Refresh current account's sort_order after normalization
        if let Some((order,)) = sqlx::query_as::<_, (i64,)>(
            "SELECT sort_order FROM accounts WHERE id = ?"
        )
        .bind(&account_id)
        .fetch_optional(pool.inner())
        .await
        .map_err(|e| e.to_string())? {
            current_order = order;
        }
    }

    // Validate direction
    if direction != "up" && direction != "down" {
        return Err("Invalid direction. Use 'up' or 'down'".to_string());
    }

    // Get the account that will be swapped with (within the same group)
    let swap_account: Option<(String, i64)> = if direction == "up" {
        println!("DEBUG: Looking for account to swap UP (sort_order < {})", current_order);
        sqlx::query_as(
            "SELECT id, sort_order FROM accounts WHERE \"group\" = ? AND sort_order < ? ORDER BY sort_order DESC LIMIT 1"
        )
        .bind(&current_group)
        .bind(current_order)
        .fetch_optional(pool.inner())
        .await
        .map_err(|e| e.to_string())?
    } else {
        println!("DEBUG: Looking for account to swap DOWN (sort_order > {})", current_order);
        sqlx::query_as(
            "SELECT id, sort_order FROM accounts WHERE \"group\" = ? AND sort_order > ? ORDER BY sort_order ASC LIMIT 1"
        )
        .bind(&current_group)
        .bind(current_order)
        .fetch_optional(pool.inner())
        .await
        .map_err(|e| e.to_string())?
    };

    if let Some((swap_id, swap_order)) = swap_account {
        println!("DEBUG: Found swap candidate id={}, sort_order={}", swap_id, swap_order);
        
        // Swap the sort orders
        sqlx::query("UPDATE accounts SET sort_order = ? WHERE id = ?")
            .bind(swap_order)
            .bind(&account_id)
            .execute(pool.inner())
            .await
            .map_err(|e| {
                let err_msg = format!("Update failed (step 1): {}", e);
                println!("DEBUG: {}", err_msg);
                err_msg
            })?;

        sqlx::query("UPDATE accounts SET sort_order = ? WHERE id = ?")
            .bind(current_order)
            .bind(&swap_id)
            .execute(pool.inner())
            .await
            .map_err(|e| {
                let err_msg = format!("Update failed (step 2): {}", e);
                println!("DEBUG: {}", err_msg);
                err_msg
            })?;

        println!("DEBUG: Reorder successful");
        Ok(SuccessResponse { success: true })
    } else {
        // No adjacent account found - already at boundary
        println!("DEBUG: No adjacent account found, already at boundary");
        Ok(SuccessResponse { success: false })
    }
}

#[tauri::command]
pub async fn delete_account_with_password(
    pool: State<'_, SqlitePool>,
    account_id: String,
    password: String,
) -> Result<SuccessResponse, String> {
    // Verify password
    let row: Option<(String,)> = sqlx::query_as(
        "SELECT value FROM settings WHERE key = 'master_password_hash'"
    )
    .fetch_optional(pool.inner())
    .await
    .map_err(|e| e.to_string())?;

    if let Some((hash,)) = row {
        if !hash.is_empty() {
            let valid = crate::services::CryptoService::verify_password(&password, &hash)
                .map_err(|e| e.to_string())?;
            
            if !valid {
                return Err("密码错误".to_string());
            }
        }
    } else {
        return Err("密码验证失败".to_string());
    }

    // Delete the account
    sqlx::query("DELETE FROM accounts WHERE id = ?")
        .bind(&account_id)
        .execute(pool.inner())
        .await
        .map_err(|e| e.to_string())?;

    Ok(SuccessResponse { success: true })
}

#[tauri::command]
pub async fn delete_accounts_batch(
    pool: State<'_, SqlitePool>,
    account_ids: Vec<String>,
    password: String,
) -> Result<SuccessResponse, String> {
    // Verify password
    let row: Option<(String,)> = sqlx::query_as(
        "SELECT value FROM settings WHERE key = 'master_password_hash'"
    )
    .fetch_optional(pool.inner())
    .await
    .map_err(|e| e.to_string())?;

    if let Some((hash,)) = row {
        if !hash.is_empty() {
            let valid = crate::services::CryptoService::verify_password(&password, &hash)
                .map_err(|e| e.to_string())?;
            
            if !valid {
                return Err("密码错误".to_string());
            }
        }
    } else {
        return Err("密码验证失败".to_string());
    }

    // Delete all accounts
    for account_id in account_ids {
        sqlx::query("DELETE FROM accounts WHERE id = ?")
            .bind(&account_id)
            .execute(pool.inner())
            .await
            .map_err(|e| e.to_string())?;
    }

    Ok(SuccessResponse { success: true })
}


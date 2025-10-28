# Google Auth Manager - macOS 应用技术开发文档

## 目录

1. [项目概述](#项目概述)
2. [技术栈](#技术栈)
3. [项目结构](#项目结构)
4. [环境搭建](#环境搭建)
5. [后端开发](#后端开发)
6. [前端开发](#前端开发)
7. [数据库设计](#数据库设计)
8. [安全设计](#安全设计)
9. [API文档](#api文档)
10. [开发流程](#开发流程)
11. [测试策略](#测试策略)
12. [部署打包](#部署打包)

---

## 项目概述

### 项目名称
Google Auth Manager - 增强的TOTP验证码管理工具

### 项目目标
解决Google Authenticator中账户过多难以管理的问题，通过智能分组、快速搜索、自定义标签等功能提升用户体验。

### 核心功能
- 账户绑定（二维码扫描/手动输入秘钥）
- 实时TOTP验证码生成
- 智能分组管理
- 快速搜索和过滤
- 秘钥加密存储
- 主密码保护
- 备份和恢复
- 一键复制验证码
- 颜色标签和自定义显示

### 目标平台
macOS（Intel & Apple Silicon）

### 应用架构
Tauri框架 - Rust后端 + Next.js/React前端

---

## 技术栈

### 后端（Rust）
- **框架**: Tauri 1.x / 2.x
- **Web框架**: Actix-web（可选，仅用于本地API）
- **数据库**: SQLite with SQLx ORM
- **TOTP生成**: totp-lite
- **加密**: AES-256-GCM (aes-gcm)
- **哈希**: Argon2
- **二维码处理**: qrcode, image
- **时间处理**: chrono
- **序列化**: serde, serde_json
- **异步运行时**: tokio

### 前端（Next.js + React）
- **框架**: Next.js 14+
- **UI库**: React 18+
- **UI组件库**: shadcn/ui
- **样式**: Tailwind CSS
- **类型检查**: TypeScript
- **状态管理**: Zustand 或 Redux Toolkit
- **二维码扫描**: html5-qrcode 或 qrcode.react
- **HTTP客户端**: axios 或 fetch
- **系统集成**: @tauri-apps/api

### 开发工具
- **包管理**: Cargo (Rust), npm/pnpm (Node.js)
- **版本控制**: Git
- **代码格式**: rustfmt, prettier
- **代码检查**: clippy, ESLint
- **构建工具**: vite (通过Tauri)

---

## 项目结构

```
google-auth-manager/
├── src-tauri/                          # Rust后端
│   ├── src/
│   │   ├── main.rs                     # 应用入口，Tauri命令注册
│   │   ├── lib.rs                      # 库根文件
│   │   ├── models/
│   │   │   ├── mod.rs                  # 数据模型导出
│   │   │   ├── account.rs              # 账户数据模型
│   │   │   ├── response.rs             # API响应模型
│   │   │   └── error.rs                # 错误类型定义
│   │   ├── services/
│   │   │   ├── mod.rs
│   │   │   ├── auth_service.rs         # TOTP生成、验证逻辑
│   │   │   ├── account_service.rs      # 账户管理逻辑
│   │   │   ├── crypto_service.rs       # 加密解密逻辑
│   │   │   └── backup_service.rs       # 备份恢复逻辑
│   │   ├── database/
│   │   │   ├── mod.rs
│   │   │   ├── db.rs                   # 数据库连接和初始化
│   │   │   ├── migrations.rs           # 数据库迁移
│   │   │   └── queries.rs              # 数据库查询
│   │   ├── commands/
│   │   │   ├── mod.rs
│   │   │   ├── account_commands.rs     # 账户相关命令
│   │   │   ├── auth_commands.rs        # 认证相关命令
│   │   │   ├── group_commands.rs       # 分组相关命令
│   │   │   └── settings_commands.rs    # 设置相关命令
│   │   ├── utils/
│   │   │   ├── mod.rs
│   │   │   ├── config.rs               # 配置管理
│   │   │   ├── path.rs                 # 路径管理
│   │   │   └── validators.rs           # 数据验证
│   │   └── error.rs                    # 全局错误处理
│   ├── migrations/                     # 数据库迁移文件
│   │   └── init.sql
│   ├── tauri.conf.json                 # Tauri配置文件
│   ├── Cargo.toml                      # Rust依赖配置
│   └── Cargo.lock
├── src/                                # Next.js/React前端
│   ├── app/
│   │   ├── layout.tsx                  # 根布局
│   │   ├── page.tsx                    # 主页面
│   │   └── globals.css                 # 全局样式
│   ├── components/
│   │   ├── layout/
│   │   │   ├── Sidebar.tsx             # 左侧边栏
│   │   │   ├── TopBar.tsx              # 顶部工具栏
│   │   │   └── MainLayout.tsx          # 主布局
│   │   ├── accounts/
│   │   │   ├── AccountCard.tsx         # 账户卡片
│   │   │   ├── AccountList.tsx         # 账户列表
│   │   │   ├── AddAccountModal.tsx     # 添加账户弹窗
│   │   │   ├── EditAccountModal.tsx    # 编辑账户弹窗
│   │   │   └── AccountActions.tsx      # 账户操作
│   │   ├── groups/
│   │   │   ├── GroupList.tsx           # 分组列表
│   │   │   ├── GroupItem.tsx           # 分组项
│   │   │   └── AddGroupModal.tsx       # 添加分组弹窗
│   │   ├── modals/
│   │   │   ├── Modal.tsx               # 通用模态框
│   │   │   ├── ConfirmDialog.tsx       # 确认对话框
│   │   │   └── QRScanner.tsx           # 二维码扫描器
│   │   └── common/
│   │       ├── Button.tsx              # 按钮组件
│   │       ├── Input.tsx               # 输入框组件
│   │       └── Loading.tsx             # 加载组件
│   ├── hooks/
│   │   ├── useAccounts.ts              # 账户管理hook
│   │   ├── useGroups.ts                # 分组管理hook
│   │   ├── useAuth.ts                  # 认证hook
│   │   ├── useSearch.ts                # 搜索hook
│   │   └── useTauri.ts                 # Tauri集成hook
│   ├── services/
│   │   ├── api.ts                      # API调用服务
│   │   ├── storage.ts                  # 本地存储服务
│   │   └── clipboard.ts                # 剪贴板服务
│   ├── store/
│   │   ├── accountStore.ts             # 账户状态管理
│   │   ├── groupStore.ts               # 分组状态管理
│   │   ├── authStore.ts                # 认证状态管理
│   │   └── index.ts                    # 状态管理集合
│   ├── types/
│   │   ├── index.ts                    # 类型定义
│   │   ├── account.ts                  # 账户类型
│   │   ├── group.ts                    # 分组类型
│   │   └── api.ts                      # API类型
│   ├── styles/
│   │   ├── globals.css                 # 全局样式
│   │   └── variables.css               # CSS变量
│   ├── utils/
│   │   ├── validators.ts               # 验证工具
│   │   ├── formatters.ts               # 格式化工具
│   │   └── constants.ts                # 常量定义
│   └── lib/
│       ├── tauri-client.ts             # Tauri客户端
│       └── qrcode-parser.ts            # 二维码解析
├── public/                             # 静态资源
│   ├── images/
│   ├── icons/
│   └── fonts/
├── next.config.js                      # Next.js配置
├── tailwind.config.ts                  # Tailwind配置
├── tsconfig.json                       # TypeScript配置
├── package.json                        # Node依赖配置
├── .env.example                        # 环境变量示例
├── .gitignore
├── README.md
└── TECHNICAL_DOCUMENTATION.md          # 本文件

```

---

## 环境搭建

### 前置要求
- macOS 11.0 或更高版本
- Node.js 18+
- Rust 1.70+
- Xcode Command Line Tools

### 安装步骤

#### 1. 安装系统工具

```bash
# 安装Xcode命令行工具
xcode-select --install

# 安装Rust（如果未安装）
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env

# 更新Rust
rustup update
```

#### 2. 克隆项目并安装依赖

```bash
# 克隆项目
git clone <repository-url>
cd google-auth-manager

# 安装Node依赖
npm install
# 或
pnpm install

# 安装Rust依赖（自动）
cargo build
```

#### 3. 环境变量配置

```bash
# 复制环境变量文件
cp .env.example .env

# 编辑.env文件
nano .env
```

`.env` 文件内容示例：
```
# Database
DATABASE_URL=sqlite:///path/to/app/database.db

# Logging
RUST_LOG=debug

# Encryption
SALT_ROUNDS=3

# App
APP_NAME=Google Auth Manager
APP_VERSION=0.1.0
```

#### 4. 启动开发环境

```bash
# 启动Tauri开发模式
npm run tauri dev

# 或分别启动后端和前端（高级用法）
# 终端1：前端开发服务器
npm run dev

# 终端2：Tauri后端
npm run tauri dev
```

---

## 后端开发

### 项目初始化

#### 创建Tauri项目（已初始化时跳过）

```bash
npm install --save-dev @tauri-apps/cli
npm run tauri init
```

#### Cargo.toml 依赖配置

```toml
[dependencies]
tauri = { version = "1.0", features = ["shell-open"] }
tokio = { version = "1", features = ["full"] }
sqlx = { version = "0.7", features = ["runtime-tokio-rustls", "sqlite"] }
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
totp-lite = "2.0"
aes-gcm = "0.10"
rand = "0.8"
chrono = "0.4"
uuid = { version = "1.0", features = ["v4", "serde"] }
base64 = "0.21"
hex = "0.4"
argon2 = "0.5"
thiserror = "1.0"
log = "0.4"
env_logger = "0.10"

[dev-dependencies]
tempfile = "3"
```

### 核心模块开发

#### 1. 数据模型 (src/models/account.rs)

```rust
use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct Account {
    pub id: String,
    pub name: String,
    pub group: String,
    pub secret: String, // 加密存储的秘钥
    pub issuer: Option<String>,
    pub color_tag: Option<String>, // 颜色标签
    pub created_at: String,
    pub last_used: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CreateAccountRequest {
    pub name: String,
    pub group: String,
    pub secret: String, // Base64编码的秘钥
    pub issuer: Option<String>,
    pub color_tag: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AccountResponse {
    pub id: String,
    pub name: String,
    pub group: String,
    pub issuer: Option<String>,
    pub code: String, // 当前验证码
    pub remaining_seconds: u32, // 倒计时秒数
    pub color_tag: Option<String>,
    pub created_at: String,
}
```

#### 2. 加密服务 (src/services/crypto_service.rs)

```rust
use aes_gcm::{
    aead::{Aead, KeyInit, Payload},
    Aes256Gcm, Nonce,
};
use argon2::Argon2;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use rand::Rng;

pub struct CryptoService;

impl CryptoService {
    /// 从主密码派生加密密钥
    pub fn derive_key(password: &str, salt: &[u8]) -> Result<[u8; 32], Box<dyn std::error::Error>> {
        let mut key = [0u8; 32];
        let argon2 = Argon2::default();
        argon2.hash_password_into(password.as_bytes(), salt, &mut key)?;
        Ok(key)
    }

    /// 生成随机盐
    pub fn generate_salt() -> Vec<u8> {
        let mut rng = rand::thread_rng();
        let mut salt = vec![0u8; 16];
        rng.fill(&mut salt[..]);
        salt
    }

    /// 加密秘钥
    pub fn encrypt_secret(secret: &str, key: &[u8; 32]) -> Result<String, Box<dyn std::error::Error>> {
        let cipher = Aes256Gcm::new(key.into());
        let mut rng = rand::thread_rng();
        let mut nonce_bytes = [0u8; 12];
        rng.fill(&mut nonce_bytes);
        let nonce = Nonce::from_slice(&nonce_bytes);

        let ciphertext = cipher.encrypt(nonce, secret.as_bytes())?;
        let mut encrypted = nonce_bytes.to_vec();
        encrypted.extend_from_slice(&ciphertext);
        
        Ok(BASE64.encode(encrypted))
    }

    /// 解密秘钥
    pub fn decrypt_secret(encrypted: &str, key: &[u8; 32]) -> Result<String, Box<dyn std::error::Error>> {
        let cipher = Aes256Gcm::new(key.into());
        let encrypted_bytes = BASE64.decode(encrypted)?;
        
        let (nonce_bytes, ciphertext) = encrypted_bytes.split_at(12);
        let nonce = Nonce::from_slice(nonce_bytes);
        
        let plaintext = cipher.decrypt(nonce, ciphertext)?;
        Ok(String::from_utf8(plaintext)?)
    }
}
```

#### 3. TOTP服务 (src/services/auth_service.rs)

```rust
use totp_lite::{totp, Sha1};

pub struct AuthService;

impl AuthService {
    /// 生成TOTP验证码
    pub fn generate_totp(secret: &str) -> Result<String, Box<dyn std::error::Error>> {
        // secret应该是Base32编码的秘钥
        let bytes = base32_decode(secret)?;
        let code = totp::<Sha1>(&bytes);
        Ok(format!("{:06}", code))
    }

    /// 获取当前TOTP验证码和倒计时秒数
    pub fn get_current_totp_with_time(secret: &str) -> Result<(String, u32), Box<dyn std::error::Error>> {
        let code = Self::generate_totp(secret)?;
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)?
            .as_secs();
        let remaining = 30 - (now % 30) as u32;
        Ok((code, remaining))
    }

    /// Base32解码
    fn base32_decode(s: &str) -> Result<Vec<u8>, Box<dyn std::error::Error>> {
        // 使用base32库或自定义实现
        // 这里简化处理，实际需要完整的Base32解码
        Ok(vec![])
    }
}
```

#### 4. 数据库初始化 (src/database/db.rs)

```rust
use sqlx::sqlite::SqlitePool;

pub async fn init_db() -> Result<SqlitePool, sqlx::Error> {
    let database_url = "sqlite:///path/to/database.db";
    let pool = SqlitePool::connect(database_url).await?;
    
    // 运行迁移
    run_migrations(&pool).await?;
    
    Ok(pool)
}

async fn run_migrations(pool: &SqlitePool) -> Result<(), sqlx::Error> {
    // 创建表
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
            last_used TEXT
        )
        "#,
    )
    .execute(pool)
    .await?;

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

    Ok(())
}
```

#### 5. Tauri命令处理 (src/commands/account_commands.rs)

```rust
use crate::models::*;
use crate::services::*;
use sqlx::SqlitePool;
use uuid::Uuid;

#[tauri::command]
pub async fn create_account(
    pool: tauri::State<'_, SqlitePool>,
    req: CreateAccountRequest,
    master_key: tauri::State<'_, [u8; 32]>,
) -> Result<AccountResponse, String> {
    // 加密秘钥
    let encrypted_secret = CryptoService::encrypt_secret(&req.secret, &master_key)
        .map_err(|e| e.to_string())?;

    let account = Account {
        id: Uuid::new_v4().to_string(),
        name: req.name.clone(),
        group: req.group.clone(),
        secret: encrypted_secret,
        issuer: req.issuer.clone(),
        color_tag: req.color_tag.clone(),
        created_at: chrono::Utc::now().to_rfc3339(),
        last_used: None,
    };

    // 保存到数据库
    sqlx::query(
        "INSERT INTO accounts (id, name, group, secret, issuer, color_tag, created_at, last_used)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(&account.id)
    .bind(&account.name)
    .bind(&account.group)
    .bind(&account.secret)
    .bind(&account.issuer)
    .bind(&account.color_tag)
    .bind(&account.created_at)
    .bind(&account.last_used)
    .execute(pool.as_ref())
    .await
    .map_err(|e| e.to_string())?;

    // 生成验证码
    let (code, remaining) = AuthService::get_current_totp_with_time(&req.secret)
        .map_err(|e| e.to_string())?;

    Ok(AccountResponse {
        id: account.id,
        name: account.name,
        group: account.group,
        issuer: account.issuer,
        code,
        remaining_seconds: remaining,
        color_tag: account.color_tag,
        created_at: account.created_at,
    })
}

#[tauri::command]
pub async fn get_all_accounts(
    pool: tauri::State<'_, SqlitePool>,
    master_key: tauri::State<'_, [u8; 32]>,
) -> Result<Vec<AccountResponse>, String> {
    let accounts: Vec<Account> = sqlx::query_as("SELECT * FROM accounts")
        .fetch_all(pool.as_ref())
        .await
        .map_err(|e| e.to_string())?;

    let mut responses = Vec::new();
    for account in accounts {
        // 解密秘钥
        let decrypted_secret = CryptoService::decrypt_secret(&account.secret, &master_key)
            .map_err(|e| e.to_string())?;

        // 生成验证码
        let (code, remaining) = AuthService::get_current_totp_with_time(&decrypted_secret)
            .map_err(|e| e.to_string())?;

        responses.push(AccountResponse {
            id: account.id,
            name: account.name,
            group: account.group,
            issuer: account.issuer,
            code,
            remaining_seconds: remaining,
            color_tag: account.color_tag,
            created_at: account.created_at,
        });
    }

    Ok(responses)
}

#[tauri::command]
pub async fn delete_account(
    pool: tauri::State<'_, SqlitePool>,
    account_id: String,
) -> Result<(), String> {
    sqlx::query("DELETE FROM accounts WHERE id = ?")
        .bind(&account_id)
        .execute(pool.as_ref())
        .await
        .map_err(|e| e.to_string())?;

    Ok(())
}
```

#### 6. main.rs 入口文件

```rust
use tauri::State;
use sqlx::SqlitePool;

#[tauri::command]
async fn init_app(pool: State<'_, SqlitePool>) -> Result<(), String> {
    // 初始化应用
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let pool = tauri::async_runtime::block_on(async {
        init_db().await.expect("Failed to initialize database")
    });

    tauri::Builder::default()
        .manage(pool)
        .invoke_handler(tauri::generate_handler![
            create_account,
            get_all_accounts,
            delete_account,
            // ... 其他命令
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

---

## 前端开发

### 项目初始化

```bash
# 创建Next.js项目
npx create-next-app@latest --typescript --tailwind

# 或使用现有项目
npm install next react react-dom typescript
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
```

### 核心组件开发

#### 1. 账户卡片组件 (src/components/accounts/AccountCard.tsx)

```tsx
'use client';

import React, { useEffect, useState } from 'react';
import { Account } from '@/types';

interface AccountCardProps {
  account: Account;
  onEdit: (account: Account) => void;
  onDelete: (accountId: string) => void;
  onCopy: (code: string) => void;
}

export function AccountCard({
  account,
  onEdit,
  onDelete,
  onCopy,
}: AccountCardProps) {
  const [remainingTime, setRemainingTime] = useState(account.remaining_seconds);
  const [currentCode, setCurrentCode] = useState(account.code);

  useEffect(() => {
    const timer = setInterval(() => {
      setRemainingTime(prev => {
        if (prev <= 1) {
          // 需要刷新验证码
          refreshCode();
          return 30;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const refreshCode = async () => {
    // 调用后端获取新验证码
    try {
      const response = await invoke('get_account_code', { 
        accountId: account.id 
      });
      setCurrentCode(response.code);
    } catch (error) {
      console.error('Failed to refresh code:', error);
    }
  };

  const progress = (remainingTime / 30) * 100;

  return (
    <div className="flex items-center gap-4 p-4 bg-white border border-gray-200 rounded-lg hover:shadow-md transition-all">
      {/* 颜色标签 */}
      <div
        className="w-1 h-10 rounded-sm flex-shrink-0"
        style={{ backgroundColor: account.color_tag || '#007AFF' }}
      />

      {/* 账户信息 */}
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-gray-900">
          {account.name}
        </div>
        <div className="text-xs text-gray-500">
          {account.issuer} • {account.group}
        </div>
      </div>

      {/* 验证码和进度 */}
      <div className="flex items-center gap-2">
        <div
          className="relative w-6 h-6 flex-shrink-0"
          style={{
            background: `conic-gradient(#34C759 ${progress}%, #e8e8e8 0)`
          }}
        >
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-xs text-gray-500 font-semibold">
              {remainingTime}
            </span>
          </div>
        </div>

        <div
          className="font-mono text-base font-semibold text-blue-600 px-3 py-2 bg-gray-100 rounded cursor-pointer hover:bg-gray-200"
          onClick={() => onCopy(currentCode)}
        >
          {currentCode.slice(0, 3)} {currentCode.slice(3, 6)}
        </div>
      </div>

      {/* 操作按钮 */}
      <div className="flex gap-2">
        <button
          onClick={() => onEdit(account)}
          className="p-2 hover:bg-gray-200 rounded transition-colors"
          title="编辑"
        >
          ✏️
        </button>
        <button
          onClick={() => onDelete(account.id)}
          className="p-2 hover:bg-gray-200 rounded transition-colors"
          title="删除"
        >
          🗑️
        </button>
      </div>
    </div>
  );
}
```

#### 2. 添加账户弹窗 (src/components/accounts/AddAccountModal.tsx)

```tsx
'use client';

import React, { useState } from 'react';
import { invoke } from '@tauri-apps/api/tauri';
import { QRScanner } from '@/components/modals/QRScanner';

interface AddAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  groups: string[];
}

export function AddAccountModal({
  isOpen,
  onClose,
  onSuccess,
  groups,
}: AddAccountModalProps) {
  const [formData, setFormData] = useState({
    name: '',
    issuer: '',
    secret: '',
    group: groups[0] || '',
    colorTag: '#007AFF',
  });
  const [showQRScanner, setShowQRScanner] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleQRScanned = (data: string) => {
    // 解析otpauth://格式的URI
    const url = new URL(data);
    const secret = url.searchParams.get('secret');
    const issuer = url.searchParams.get('issuer');
    const accountName = url.pathname.split(':')[1];

    if (secret) {
      setFormData(prev => ({
        ...prev,
        secret,
        issuer: issuer || prev.issuer,
        name: accountName || prev.name,
      }));
      setShowQRScanner(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      await invoke('create_account', {
        req: {
          name: formData.name,
          issuer: formData.issuer,
          secret: formData.secret,
          group: formData.group,
          color_tag: formData.colorTag,
        },
      });

      setFormData({
        name: '',
        issuer: '',
        secret: '',
        group: groups[0] || '',
        colorTag: '#007AFF',
      });

      onSuccess();
      onClose();
    } catch (error) {
      console.error('Failed to create account:', error);
      alert('添加账户失败');
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-md shadow-lg">
        <h2 className="text-lg font-semibold mb-4">添加新账户</h2>

        {showQRScanner ? (
          <QRScanner
            onScanned={handleQRScanned}
            onClose={() => setShowQRScanner(false)}
          />
        ) : (
          <form onSubmit={handleSubmit}>
            {/* 二维码扫描区域 */}
            <div className="mb-4 p-4 bg-gray-100 rounded text-center">
              <button
                type="button"
                onClick={() => setShowQRScanner(true)}
                className="w-full py-8 flex flex-col items-center justify-center cursor-pointer hover:bg-gray-200 transition-colors"
              >
                <span className="text-4xl mb-2">📷</span>
                <span className="text-sm text-gray-600">点击扫描二维码</span>
              </button>
            </div>

            <div className="text-center text-xs text-gray-500 mb-4">── 或 ──</div>

            {/* 手动输入 */}
            <div className="space-y-4">
              <input
                type="text"
                placeholder="账户名称"
                value={formData.name}
                onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />

              <input
                type="text"
                placeholder="发行方（可选）"
                value={formData.issuer}
                onChange={e => setFormData(prev => ({ ...prev, issuer: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              />

              <input
                type="text"
                placeholder="秘钥"
                value={formData.secret}
                onChange={e => setFormData(prev => ({ ...prev, secret: e.target.value }))}
                className="w-full px-3 py-2 font-mono text-sm border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />

              <select
                value={formData.group}
                onChange={e => setFormData(prev => ({ ...prev, group: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {groups.map(group => (
                  <option key={group} value={group}>
                    {group}
                  </option>
                ))}
              </select>

              {/* 颜色选择 */}
              <div className="flex gap-2">
                {['#007AFF', '#FF3B30', '#34C759', '#FF9500', '#AF52DE', '#FFCC00'].map(
                  color => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, colorTag: color }))}
                      className={`w-8 h-8 rounded ${
                        formData.colorTag === color ? 'ring-2 ring-offset-2' : ''
                      }`}
                      style={{
                        backgroundColor: color,
                        borderColor: formData.colorTag === color ? '#333' : 'transparent',
                      }}
                    />
                  )
                )}
              </div>
            </div>

            {/* 按钮 */}
            <div className="flex gap-2 mt-6">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-2 bg-gray-100 text-gray-900 rounded hover:bg-gray-200 transition-colors"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className="flex-1 px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50 transition-colors"
              >
                {isLoading ? '添加中...' : '添加'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
```

#### 3. 主页面 (src/app/page.tsx)

```tsx
'use client';

import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/tauri';
import { MainLayout } from '@/components/layout/MainLayout';
import { AccountCard } from '@/components/accounts/AccountCard';
import { AddAccountModal } from '@/components/accounts/AddAccountModal';
import { Account } from '@/types';

export default function Home() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [filteredAccounts, setFilteredAccounts] = useState<Account[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [selectedGroup, setSelectedGroup] = useState('全部账户');
  const [showAddModal, setShowAddModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadAccounts();
    loadGroups();

    // 每秒刷新验证码
    const interval = setInterval(() => {
      loadAccounts();
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    filterAccounts();
  }, [accounts, selectedGroup, searchQuery]);

  const loadAccounts = async () => {
    try {
      const data = await invoke<Account[]>('get_all_accounts');
      setAccounts(data);
    } catch (error) {
      console.error('Failed to load accounts:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadGroups = async () => {
    try {
      const data = await invoke<string[]>('get_groups');
      setGroups(['全部账户', ...data]);
    } catch (error) {
      console.error('Failed to load groups:', error);
    }
  };

  const filterAccounts = () => {
    let filtered = accounts;

    // 按分组过滤
    if (selectedGroup !== '全部账户') {
      filtered = filtered.filter(acc => acc.group === selectedGroup);
    }

    // 按搜索词过滤
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        acc =>
          acc.name.toLowerCase().includes(query) ||
          (acc.issuer?.toLowerCase().includes(query) ?? false)
      );
    }

    setFilteredAccounts(filtered);
  };

  const handleCopy = async (code: string) => {
    await navigator.clipboard.writeText(code);
    // 显示复制成功提示
    alert('已复制到剪贴板');
  };

  const handleDelete = async (accountId: string) => {
    if (confirm('确定要删除此账户吗？')) {
      try {
        await invoke('delete_account', { accountId });
        loadAccounts();
      } catch (error) {
        console.error('Failed to delete account:', error);
        alert('删除失败');
      }
    }
  };

  return (
    <MainLayout
      selectedGroup={selectedGroup}
      onSelectGroup={setSelectedGroup}
      groups={groups}
      onAddGroup={() => {
        // TODO: 实现添加分组
      }}
    >
      <div className="space-y-4">
        {/* 搜索栏 */}
        <input
          type="text"
          placeholder="搜索账户..."
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />

        {/* 账户列表 */}
        {isLoading ? (
          <div className="text-center py-8 text-gray-500">加载中...</div>
        ) : filteredAccounts.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            {accounts.length === 0 ? '还没有添加账户' : '没有找到匹配的账户'}
          </div>
        ) : (
          filteredAccounts.map(account => (
            <AccountCard
              key={account.id}
              account={account}
              onEdit={() => {
                // TODO: 实现编辑
              }}
              onDelete={handleDelete}
              onCopy={handleCopy}
            />
          ))
        )}
      </div>

      {/* 添加账户按钮 */}
      <button
        onClick={() => setShowAddModal(true)}
        className="fixed bottom-6 right-6 w-14 h-14 bg-blue-500 text-white rounded-full flex items-center justify-center text-2xl hover:bg-blue-600 shadow-lg transition-colors"
      >
        ➕
      </button>

      {/* 添加账户弹窗 */}
      <AddAccountModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSuccess={loadAccounts}
        groups={groups.filter(g => g !== '全部账户')}
      />
    </MainLayout>
  );
}
```

---

## 数据库设计

### 数据库表结构

#### accounts 表

```sql
CREATE TABLE accounts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    "group" TEXT NOT NULL,
    secret TEXT NOT NULL,          -- 加密的秘钥
    issuer TEXT,
    color_tag TEXT,                -- 颜色标签 (hex值)
    created_at TEXT NOT NULL,      -- RFC3339格式
    last_used TEXT,                -- RFC3339格式
    CREATED INDEX idx_group ON "group",
    CREATE INDEX idx_name ON name
);
```

#### settings 表

```sql
CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
```

#### 初始设置数据

```sql
INSERT INTO settings (key, value) VALUES
('master_password_hash', ''),
('master_password_salt', ''),
('app_version', '0.1.0'),
('last_backup', '');
```

### 数据库操作模式

- 使用SQLx进行异步数据库操作
- 所有敏感数据（秘钥）加密存储
- 使用索引加快查询速度

---

## 安全设计

### 主密码流程

1. **首次启动**：用户设置主密码
   - 生成随机盐
   - 使用Argon2 KDF派生密钥
   - 哈希主密码存储
   - 保存盐到settings表

2. **应用启动**：
   - 如果设置了主密码，显示登录界面
   - 用户输入主密码
   - 使用保存的盐进行密钥派生
   - 验证主密码哈希
   - 若验证成功，在内存中保持解密密钥

3. **敏感操作**：
   - 创建账户：使用内存中的密钥加密秘钥
   - 获取账户：使用内存中的密钥解密秘钥
   - 导出数据：重新验证主密码

### 秘钥加密

```
明文秘钥 → Derive Key from Master Password → AES-256-GCM 加密 → Base64编码 → 存储在数据库
```

### 建议的安全措施

1. **应用启动时清除敏感数据**
   - 主密码验证后在超时时清除内存中的密钥

2. **Keychain集成（可选）**
   - macOS Keychain存储主密钥
   - 避免重复输入密码

3. **备份保护**
   - 导出的备份文件同样加密
   - 提供导入恢复功能

4. **权限控制**
   - Tauri沙箱限制文件系统访问
   - 只允许访问特定目录

---

## API文档

### Tauri命令列表

#### 账户相关

##### create_account
创建新账户

**请求参数**：
```typescript
{
  req: {
    name: string;        // 账户名称
    group: string;       // 分组
    secret: string;      // Base32编码的秘钥
    issuer?: string;     // 发行方
    color_tag?: string;  // 颜色标签
  }
}
```

**返回值**：
```typescript
{
  id: string;
  name: string;
  group: string;
  issuer?: string;
  code: string;           // 当前验证码
  remaining_seconds: number; // 倒计时秒数
  color_tag?: string;
  created_at: string;
}
```

##### get_all_accounts
获取所有账户及当前验证码

**请求参数**：无

**返回值**：
```typescript
Array<{
  id: string;
  name: string;
  group: string;
  issuer?: string;
  code: string;
  remaining_seconds: number;
  color_tag?: string;
  created_at: string;
}>
```

##### get_account
获取单个账户详情

**请求参数**：
```typescript
{
  accountId: string;
}
```

**返回值**：同create_account返回值

##### update_account
更新账户信息

**请求参数**：
```typescript
{
  accountId: string;
  name?: string;
  group?: string;
  issuer?: string;
  color_tag?: string;
}
```

**返回值**：更新后的账户信息

##### delete_account
删除账户

**请求参数**：
```typescript
{
  accountId: string;
}
```

**返回值**：`{ success: boolean }`

#### 分组相关

##### get_groups
获取所有分组及账户数

**请求参数**：无

**返回值**：
```typescript
Array<{
  name: string;
  count: number;
}>
```

##### create_group
创建新分组

**请求参数**：
```typescript
{
  name: string;
}
```

**返回值**：`{ success: boolean }`

##### delete_group
删除分组（移至默认分组）

**请求参数**：
```typescript
{
  name: string;
}
```

**返回值**：`{ success: boolean }`

#### 认证相关

##### verify_master_password
验证主密码

**请求参数**：
```typescript
{
  password: string;
}
```

**返回值**：`{ valid: boolean }`

##### set_master_password
设置主密码

**请求参数**：
```typescript
{
  password: string;
}
```

**返回值**：`{ success: boolean }`

#### 备份相关

##### export_backup
导出加密备份

**请求参数**：无

**返回值**：
```typescript
{
  filename: string;
  path: string;
}
```

##### import_backup
导入备份

**请求参数**：
```typescript
{
  filePath: string;
  password?: string;
}
```

**返回值**：`{ success: boolean; importedCount: number }`

---

## 开发流程

### Phase 1: MVP (第1-2周)

**后端**：
- [ ] 项目初始化和Tauri配置
- [ ] 数据库初始化和迁移
- [ ] 加密服务实现
- [ ] TOTP生成服务
- [ ] 基础CRUD命令
- [ ] 主密码验证

**前端**：
- [ ] 项目初始化
- [ ] 主布局组件
- [ ] 账户列表显示
- [ ] 验证码动态更新
- [ ] 基本搜索功能
- [ ] 分组过滤

**集成**：
- [ ] Tauri IPC通信
- [ ] 端到端测试
- [ ] 基础UI调整

### Phase 2: 增强功能 (第3-4周)

**后端**：
- [ ] 二维码解析
- [ ] 备份导出
- [ ] 备份导入恢复
- [ ] 高级查询（搜索、排序）

**前端**：
- [ ] 二维码扫描器
- [ ] 添加账户弹窗完善
- [ ] 编辑账户功能
- [ ] 导入导出UI

**集成**：
- [ ] 完整流程测试
- [ ] 性能优化

### Phase 3: 高级功能 (第5-6周)

**后端**：
- [ ] Keychain集成
- [ ] Touch ID/Face ID支持
- [ ] 菜单栏支持

**前端**：
- [ ] 菜单栏实现
- [ ] 快捷键支持
- [ ] UI/UX完善

**集成**：
- [ ] 全量测试
- [ ] 打包和发布

---

## 测试策略

### 单元测试

**后端 Rust 测试**：
```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_totp_generation() {
        let secret = "JBSWY3DPEHPK3PXP";
        let (code, remaining) = AuthService::get_current_totp_with_time(secret)
            .expect("Failed to generate TOTP");
        
        assert_eq!(code.len(), 6);
        assert!(remaining > 0 && remaining <= 30);
    }

    #[test]
    fn test_encryption_decryption() {
        let secret = "my_secret_key";
        let key = [0u8; 32];
        
        let encrypted = CryptoService::encrypt_secret(secret, &key)
            .expect("Failed to encrypt");
        
        let decrypted = CryptoService::decrypt_secret(&encrypted, &key)
            .expect("Failed to decrypt");
        
        assert_eq!(secret, decrypted);
    }
}
```

**前端 React 测试**：
```typescript
import { render, screen } from '@testing-library/react';
import { AccountCard } from '@/components/accounts/AccountCard';

describe('AccountCard', () => {
  it('should display account information', () => {
    const account = {
      id: '1',
      name: 'Gmail',
      group: 'Work',
      code: '123456',
      remaining_seconds: 15,
      // ... 其他属性
    };

    render(
      <AccountCard
        account={account}
        onEdit={() => {}}
        onDelete={() => {}}
        onCopy={() => {}}
      />
    );

    expect(screen.getByText('Gmail')).toBeInTheDocument();
    expect(screen.getByText('123456')).toBeInTheDocument();
  });
});
```

### 集成测试

- 数据库操作测试
- Tauri命令调用测试
- 前后端通信测试

### 手动测试清单

- [ ] 首次启动设置主密码
- [ ] 添加账户（扫描二维码）
- [ ] 添加账户（手动输入秘钥）
- [ ] 验证码每30秒更新
- [ ] 倒计时秒数正确显示
- [ ] 搜索功能正常工作
- [ ] 分组过滤正常工作
- [ ] 删除账户功能正常
- [ ] 复制验证码到剪贴板
- [ ] 导出/导入备份
- [ ] 主密码验证
- [ ] 应用在菜单栏显示（如果实现）

---

## 部署打包

### 构建应用

```bash
# 为macOS构建
npm run tauri build

# 构建结果位置
# - 应用包: src-tauri/target/release/bundle/macos/
# - DMG镜像: src-tauri/target/release/bundle/dmg/

# 签名和公证（可选，用于分发）
# 需要配置开发者证书和权限
```

### 配置文件 (tauri.conf.json)

```json
{
  "build": {
    "beforeBuildCommand": "npm run build",
    "beforeDevCommand": "npm run dev",
    "devPath": "http://localhost:3000",
    "frontendDist": "../out"
  },
  "app": {
    "windows": [
      {
        "title": "Google Auth Manager",
        "width": 1200,
        "height": 800,
        "resizable": true,
        "fullscreen": false
      }
    ]
  },
  "bundle": {
    "active": true,
    "targets": ["dmg", "app"],
    "icon": ["icons/icon.png"],
    "macOS": {
      "minimumSystemVersion": "11.0"
    }
  }
}
```

### 发布流程

1. 版本号更新（Cargo.toml & package.json）
2. 更新CHANGELOG
3. 构建应用
4. 创建GitHub Release
5. 上传DMG和应用包
6. 发布到应用商店（如果计划）

---

## 常见问题

### Q: 如何处理秘钥的安全存储？
A: 使用AES-256-GCM加密，密钥由主密码通过Argon2 KDF派生。秘钥在数据库中以加密形式存储，只在使用时在内存中解密。

### Q: TOTP验证码如何实时更新？
A: 前端每秒调用后端的get_all_accounts命令获取新验证码。后端根据当前时间戳实时生成验证码。

### Q: 如何确保应用的安全性？
A: 
- 所有数据本地存储，无网络传输
- Tauri沙箱隔离
- 主密码保护敏感操作
- 秘钥加密存储

### Q: 支持哪些TOTP算法？
A: 目前支持SHA1（默认）。可扩展支持SHA256、SHA512等。

### Q: 如何实现备份功能？
A: 导出加密的JSON文件，包含所有账户信息。导入时需要验证主密码。

---

## 参考资源

- [Tauri官方文档](https://tauri.app)
- [Next.js文档](https://nextjs.org)
- [Rust Book](https://doc.rust-lang.org/book/)
- [TOTP标准 RFC 6238](https://tools.ietf.org/html/rfc6238)
- [OTPAuth URI格式](https://github.com/google/google-authenticator/wiki/Key-Uri-Format)
- [SQLx文档](https://github.com/launchbadge/sqlx)
- [shadcn/ui文档](https://ui.shadcn.com)

---

## 许可证

本项目采用MIT许可证。

---

## 联系方式

如有问题或建议，请提交Issue或Pull Request。

---

**最后更新**: 2024年
**文档版本**: 1.0


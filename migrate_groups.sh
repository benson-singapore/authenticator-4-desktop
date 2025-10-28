#!/bin/bash

echo "🔄 数据库迁移 - 创建分组表"
echo "============================="
echo ""

DB_PATH=~/Library/Application\ Support/com.googleauthmanager.app/database.db

if [ ! -f "$DB_PATH" ]; then
    echo "ℹ️  数据库不存在，将在启动应用时自动创建"
    echo "请运行: npm run tauri:dev"
    exit 0
fi

echo "📊 正在检查数据库..."

# 创建 groups 表
sqlite3 "$DB_PATH" << SQL
-- 创建 groups 表
CREATE TABLE IF NOT EXISTS groups (
    name TEXT PRIMARY KEY,
    created_at TEXT NOT NULL
);

-- 从现有账户中提取分组
INSERT OR IGNORE INTO groups (name, created_at)
SELECT DISTINCT "group", datetime('now')
FROM accounts;

-- 确保默认分组存在
INSERT OR IGNORE INTO groups (name, created_at) VALUES ('默认', datetime('now'));

-- 显示结果
SELECT '✅ 分组表创建成功';
SELECT '📋 现有分组:';
SELECT '  - ' || name FROM groups ORDER BY name;
.exit
SQL

echo ""
echo "✅ 迁移完成！"
echo ""
echo "🚀 现在重启应用："
echo "   npm run tauri:dev"
echo ""
echo "📝 现在创建分组后，分组会立即显示在侧边栏！"

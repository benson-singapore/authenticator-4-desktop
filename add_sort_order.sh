#!/bin/bash

echo "🔄 数据库升级 - 添加分组排序功能"
echo "====================================="
echo ""

DB_PATH=~/Library/Application\ Support/com.googleauthmanager.app/database.db

if [ ! -f "$DB_PATH" ]; then
    echo "ℹ️  数据库不存在，将在启动应用时自动创建"
    echo "请运行: npm run tauri:dev"
    exit 0
fi

echo "📊 正在升级数据库..."

# 备份数据库
cp "$DB_PATH" "$DB_PATH.backup_before_sort_$(date +%Y%m%d_%H%M%S)"
echo "✅ 已备份数据库"

# 升级数据库结构
sqlite3 "$DB_PATH" << SQL
-- 创建新的 groups 表（带 sort_order）
CREATE TABLE IF NOT EXISTS groups_new (
    name TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

-- 复制数据并分配排序号
INSERT INTO groups_new (name, sort_order, created_at)
SELECT 
    name, 
    ROW_NUMBER() OVER (ORDER BY name) - 1 as sort_order,
    created_at
FROM groups;

-- 删除旧表，重命名新表
DROP TABLE groups;
ALTER TABLE groups_new RENAME TO groups;

-- 显示结果
SELECT '✅ 分组表升级成功！';
SELECT '📋 分组列表（按排序）:';
SELECT '  ' || sort_order || '. ' || name || ' (' || (SELECT COUNT(*) FROM accounts WHERE "group" = groups.name) || ' 个账户)' 
FROM groups 
ORDER BY sort_order;
.exit
SQL

echo ""
echo "✅ 升级完成！"
echo ""
echo "🆕 新功能："
echo "   - 在「管理分组」对话框中，每个分组旁边会显示上/下箭头按钮"
echo "   - 点击箭头可以调整分组在侧边栏的显示顺序"
echo ""
echo "🚀 现在重启应用："
echo "   npm run tauri:dev"
echo ""

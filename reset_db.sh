#!/bin/bash

echo "🔧 Google Auth Manager 数据库重置脚本"
echo "======================================"
echo ""

DB_PATH=~/Library/Application\ Support/com.googleauthmanager.app/database.db

# 检查数据库是否存在
if [ ! -f "$DB_PATH" ]; then
    echo "ℹ️  数据库不存在，将在启动应用时自动创建"
    echo ""
    echo "请运行: npm run tauri:dev"
    exit 0
fi

echo "📊 当前数据库信息："
sqlite3 "$DB_PATH" << SQL
SELECT '📌 账户总数: ' || COUNT(*) FROM accounts;
SELECT '📌 分组数: ' || COUNT(DISTINCT "group") FROM accounts;
.exit
SQL

echo ""
echo "⚠️  即将清空数据库..."
echo ""

# 备份
echo "💾 正在备份数据库..."
cp "$DB_PATH" "$DB_PATH.backup"
echo "✅ 备份完成: $DB_PATH.backup"
echo ""

# 清空数据
echo "🗑️  正在清空账户数据..."
sqlite3 "$DB_PATH" "DELETE FROM accounts;"
echo "✅ 数据已清空"
echo ""

# 验证
REMAINING=$(sqlite3 "$DB_PATH" "SELECT COUNT(*) FROM accounts;")
echo "✅ 验证：数据库中还有 $REMAINING 个账户"
echo ""

echo "🚀 现在可以重启应用了："
echo "   npm run tauri:dev"
echo ""
echo "然后重新添加账户即可！"

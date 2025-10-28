#!/bin/bash

echo "🔍 数据库检查脚本"
echo "================="
echo ""

DB_PATH="$HOME/.google-auth-manager/database.db"

# 检查数据库文件是否存在
if [ -f "$DB_PATH" ]; then
    echo "✅ 数据库文件找到: $DB_PATH"
    echo "📊 文件大小: $(du -h "$DB_PATH" | cut -f1)"
    echo ""
    
    # 查询账户数量
    echo "📋 数据库内容："
    sqlite3 "$DB_PATH" << SQL
.mode list
.separator " | "

-- 账户总数
SELECT '📌 总账户数: ' || COUNT(*) FROM accounts;

-- 分组统计
SELECT '📌 分组统计:';
SELECT '  - ' || "group" || ': ' || COUNT(*) || ' 个账户' FROM accounts GROUP BY "group";

-- 最后添加的账户
SELECT '📌 最后添加的账户:';
SELECT '  - ' || name || ' (' || issuer || ') [' || "group" || ']' FROM accounts ORDER BY created_at DESC LIMIT 3;

SQL
else
    echo "❌ 数据库文件未找到: $DB_PATH"
    echo ""
    echo "💡 解决方案:"
    echo "1. 启动应用: npm run tauri:dev"
    echo "2. 应用会自动创建数据库"
    echo "3. 然后运行此脚本"
fi

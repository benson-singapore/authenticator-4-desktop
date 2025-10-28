#!/bin/bash

echo "🔄 修复编辑功能 - 清理缓存并重启"
echo "========================================"
echo ""

cd /Users/benson/Documents/project-rust/google-auth-tools

echo "1️⃣ 清理 Next.js 缓存..."
rm -rf .next
echo "   ✅ 清理 .next/"

rm -rf node_modules/.cache
echo "   ✅ 清理 node_modules/.cache/"

echo ""
echo "2️⃣ 清理完成！"
echo ""
echo "3️⃣ 现在请："
echo "   1. 停止当前运行的应用 (Ctrl+C)"
echo "   2. 运行: npm run tauri:dev"
echo "   3. 在应用窗口按 Cmd+Shift+R 强制刷新"
echo ""
echo "4️⃣ 然后测试："
echo "   - 点击编辑按钮"
echo "   - 修改账户名称"
echo "   - 等待 5 秒"
echo "   - ✅ 输入应该保持不变"
echo ""
echo "修复完成！🎉"

# 🔄 重启应用指南

## 问题：编辑账户时数据立刻恢复

这个问题已经在代码中修复了，但需要完全重启应用才能生效。

---

## ✅ 完全重启步骤

### 1. 停止当前进程
```bash
# 在终端中按 Ctrl+C 停止应用
```

### 2. 清理 Node.js 缓存
```bash
cd /Users/benson/Documents/project-rust/google-auth-tools
rm -rf .next
rm -rf node_modules/.cache
```

### 3. 重新启动
```bash
npm run tauri:dev
```

### 4. 强制刷新浏览器
在应用窗口中：
```
Mac: Cmd+Shift+R
Windows/Linux: Ctrl+Shift+R
```

---

## 🧪 测试修复

1. 点击任意账户的"编辑"按钮
2. 修改账户名称（如从 "Gmail" 改为 "Gmail 2"）
3. 等待 5-10 秒（让 TOTP 刷新几次）
4. ✅ 输入的内容应该保持不变
5. 点击"保存"
6. ✅ 修改应该成功保存

---

## 🔍 如何验证修复生效

### 打开开发者工具
```
Mac: Cmd+Option+I
Windows/Linux: F12
```

### 查看 Console 日志
编辑账户时应该**看不到**以下内容：
- ❌ 频繁的 "Loaded accounts" 日志
- ❌ 表单被重置的迹象

### 查看代码版本
在 Console 中执行：
```javascript
// 检查 EditAccountModal 是否使用了正确的依赖
console.log('Check if edit modal is using account?.id dependency');
```

---

## 💡 如果还是不行

### 方案 A: 完全清理并重启
```bash
# 停止应用 (Ctrl+C)

# 清理所有缓存
cd /Users/benson/Documents/project-rust/google-auth-tools
rm -rf .next
rm -rf node_modules/.cache
rm -rf out
rm -rf src-tauri/target/debug

# 重新构建
npm run tauri:dev
```

### 方案 B: 检查文件是否正确
```bash
# 查看 EditAccountModal.tsx 的关键行
grep -A 2 "useEffect" src/components/accounts/EditAccountModal.tsx | head -10
```

应该看到：
```typescript
  useEffect(() => {
    if (account && isOpen) {
      setFormData({
  }, [account?.id, isOpen, groups]);  // ← 注意这里是 account?.id
```

**关键**：依赖数组应该是 `[account?.id, isOpen, groups]`，而不是 `[account, isOpen, groups]`

---

## 📋 验证清单

- [ ] 停止应用 (Ctrl+C)
- [ ] 清理缓存 (`rm -rf .next node_modules/.cache`)
- [ ] 重启应用 (`npm run tauri:dev`)
- [ ] 强制刷新浏览器 (Cmd+Shift+R)
- [ ] 测试编辑功能
- [ ] 验证修改保持不变

---

## 🎯 预期行为

### ✅ 正确行为
1. 打开编辑窗口
2. 修改字段
3. 等待 TOTP 刷新
4. **输入的内容保持不变** ✅
5. 可以正常保存

### ❌ 错误行为（已修复）
1. 打开编辑窗口
2. 修改字段
3. TOTP 刷新（每秒）
4. **输入被重置为原值** ❌ （已修复）

---

现在执行以下命令完全重启：

```bash
# 1. 停止应用 (Ctrl+C)

# 2. 清理缓存
cd /Users/benson/Documents/project-rust/google-auth-tools
rm -rf .next node_modules/.cache

# 3. 重启
npm run tauri:dev
```

重启后，编辑功能应该正常工作了！🎉

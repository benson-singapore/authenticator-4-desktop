# Authenticator Desktop

一个本地桌面 TOTP 验证器，支持动态验证码、分组管理、批量导入导出和主密码锁屏。应用窗口和安装包名称目前仍为 **Google Auth Manager**。

项目使用 Tauri 1、Rust、SQLite / SQLx、Next.js 14、React、TypeScript、Tailwind CSS、shadcn/ui 和 Zustand。桌面配置面向 macOS，最低系统版本为 macOS 11；其他平台尚未在本项目中验证。

## 功能

- 手动输入 Base32 密钥，或上传认证二维码图片添加账户。
- 支持标准 `otpauth://totp/` 二维码和 Google Authenticator 迁移二维码；当前验证码固定为 **SHA1、6 位数字、30 秒周期**，新增时拒绝不兼容配置。
- 查看验证码和剩余秒数，点击验证码或复制按钮复制；列表每秒向本地后端刷新。
- 按账户名称、发行方搜索，按分组筛选，设置颜色标签。
- 编辑账户名称、发行方、分组和颜色；账户密钥不能在编辑窗口修改。
- 新建、重命名、删除及排序分组；账户上下移动只在同一分组内生效。
- 单个、全部或批量选择账户导出，通过本应用的二维码 / 文件导入。
- 设置主密码、手动锁定、五分钟无鼠标或键盘等活动后自动锁定；设置主密码后启动需解锁。

## 开发环境

准备 Node.js 18.17 或更高版本、npm、Rust 工具链（推荐与发布配置一致的 1.91.1）和 macOS Xcode Command Line Tools：

```bash
xcode-select --install
node --version
npm --version
rustc --version
cargo --version
```

仓库提供 `src-tauri/Cargo.lock`，本地未设置 `rust-toolchain` 文件；发布工作流固定使用 Rust 1.91.1 和 Node.js 22，建议本地构建与之保持一致。以下命令均在项目根目录执行：

```bash
npm ci
npm run tauri:dev
```

`tauri:dev` 会自动启动 Next.js 开发服务（端口 3000）并编译、打开桌面窗口。不要再同时运行另一份 `npm run dev` 占用该端口。

只开发前端页面时：

```bash
npm run dev
```

浏览器打开 `http://localhost:3000`。普通浏览器没有 Tauri IPC 环境，账户数据库、密码、导入导出等功能需要在桌面窗口操作；浏览器预览不等于完整应用可用。

## 构建与检查

```bash
# 前端校验与隔离回归测试
npm run lint
npx tsc --noEmit
npm test

# 前端静态构建，输出到 out/
npm run build

# Rust 测试（测试使用内存 SQLite，不读取个人数据库）
cargo test --locked --manifest-path src-tauri/Cargo.toml

# 桌面生产构建，会自动执行 npm run build
npm run tauri:build
```

本地桌面产物默认位于 `src-tauri/target/release/bundle/`。如果配置了共享 `CARGO_TARGET_DIR` 或显式目标架构，请以 Cargo / Tauri 实际输出路径为准。本地构建不代表已完成签名、公证或发布；下述标签工作流另外执行 ad-hoc 签名与发布，未配置 Apple 开发者签名或公证。

`npm run start` 是保留的 Next.js 脚本；本项目设置了 `output: 'export'`，静态预览应服务 `out/` 目录，桌面发行由 Tauri 加载该目录。

### Tag 自动构建与发布

实际入口为 [`.github/workflows/release.yml`](.github/workflows/release.yml)，推送 `v*` 标签时触发，并校验稳定版 `vX.Y.Z`、各版本字段及标签对应提交中的 `docs/update/vX.Y.Z.md`。工作流使用锁定依赖构建 Apple Silicon 应用，执行 ad-hoc 签名、校验并打包 DMG，随后创建或更新对应的 GitHub Release；ad-hoc 签名不包含 Apple 公证。

发布操作规范见 [`.agents/skills/google-auth-tools-release/SKILL.md`](.agents/skills/google-auth-tools-release/SKILL.md)，更新日志规范见 [`.agents/skills/release-notes/SKILL.md`](.agents/skills/release-notes/SKILL.md)。发布前需明确版本、准备并提交对应更新日志；上述配置存在不表示 Actions 已执行或发布成功。

## 操作步骤

### 添加账户

1. 在左侧选定分组，点击右上角“添加账户”；空列表也可点击“添加第一个账户”。新账户默认使用当前选中的分组。
2. 上传不超过 10 MB 的清晰二维码图片，识别成功后自动进入“手动输入 / 核对”；也可以直接切换到该页粘贴密钥。
3. 填写账户名称，按需补充发行方、选择分组和颜色。密钥默认隐藏，可点击“显示”核对；输入中的空白、小写字母和末尾填充符会在保存时整理。
4. 点击“添加账户”。成功后窗口关闭，列表和分组计数立即更新；失败时保留输入并显示错误，修正后可以重试。

二维码识别只填写表单，不会立即保存。Google Authenticator 迁移二维码包含多个账户时，**添加账户窗口只取第一个**，会明确提示；批量迁移请使用“导入”入口。不要把 HOTP、非 SHA1、8 位或其他周期的认证信息当作当前支持的 TOTP 添加。

取消、Esc、右上角关闭或点击遮罩会放弃本次新增输入；保存期间关闭和提交按钮暂时禁用，避免重复请求。识别图片期间可以取消。

### 查看、复制和编辑

- 点击验证码或复制图标复制当前六位验证码；确保系统时间准确，以免验证码无效。
- 点击账户右侧的编辑图标，修改资料后点击“保存修改”，不再需要手动刷新。
- 发行方可以清空；取消编辑不会保存。编辑期间的自动验证码刷新不会覆盖正在填写的内容。
- 若保存后账户不再符合原搜索条件，会清除该搜索；移到其他分组时，会切换到目标分组，以便看到保存结果。
- 更换密钥需新增一个账户。确认新账户可用并保留恢复手段后，再决定是否删除旧账户。

### 分组和排序

点击左下角“管理分组”维护分组，新增的空分组也会显示。删除分组会把其中账户移到“默认”，默认分组不能删除或重命名。账户卡片上的上下箭头调整同组账户顺序，搜索结果中的相邻项不一定就是后台排序的相邻项。

### 导出、导入与删除

1. 在“设置 → 安全”设置至少六个字符的主密码；修改密码时需验证当前密码。
2. 点击卡片的导出图标导出单个账户，或顶部导出图标导出全部账户；批量选择后可以导出选中账户。
3. 输入主密码后生成本应用格式的二维码，可点击“保存为文件”。文件保存在应用数据目录，完成后会显示路径。
4. 点击顶部导入图标，上传本应用导出的二维码图片或选择 `.txt` / `.json` 文件。导入按账户 ID 覆盖同 ID 记录，不会按名称去重。
5. 普通网站的绑定二维码用“添加账户”；“导入”中的 Google 迁移二维码支持逐个创建多个账户，但其旧有解析器支持范围有限，批量迁移后请核对成功数量和验证码。
6. 单个删除需确认；设置主密码后需密码确认。批量删除要求先设置主密码，删除后无法撤销。

本应用的导出二维码是专用备份格式，不能承诺可被 Google Authenticator 等第三方验证器直接导入。大量账户可能超过单张二维码容量，遇到生成失败可分批导出。

## 数据与安全注意事项

- SQLite 数据库存储在 Tauri 的应用数据目录内，文件名为 `database.db`。macOS 通常为 `~/Library/Application Support/com.googleauthmanager.app/`；若系统路径解析失败，代码回退到 `~/.google-auth-manager/`。
- OTP 密钥使用 AES-256-GCM 存储，主密码使用 Argon2 哈希校验。**当前数据加密密钥仍由代码内固定默认口令和盐派生，主密码用于界面解锁和敏感操作验证，并未用于重新加密数据库。** 请勿将其视为抵抗本机文件读取或逆向分析的成熟密码保险库。
- 导出中的账户密钥保留数据库密文，外层只做 Base64 编码；导入接口目前不使用密码参数，不存在独立的“备份密码加密”。备份、二维码截图和数据库文件均应按敏感数据保管。
- 账户核心处理在本地完成。主密码锁定属于当前实现的应用界面保护，不能替代操作系统账户、磁盘加密或设备访问控制。
- 正常开发版和安装版可能访问同一应用数据目录。测试请使用隔离系统用户 / 容器环境或内存 SQLite，不要直接对个人数据库运行测试、迁移或重置脚本。
- 仓库包含 `reset_db.sh` 等历史修复脚本，不是常规启动步骤。执行任何数据处理脚本前，先阅读脚本并备份个人数据；不要在问题排查输出中分享密钥、二维码原文或数据库内容。

## 目录

```text
src/app/                  页面入口与全局样式
src/components/accounts/  新增、编辑和账户卡片
src/components/modals/    分组、设置、导入导出与确认窗口
src/components/ui/        共用 UI 组件
src/lib/                  Tauri 客户端、表单校验与二维码解析
src/store/                Zustand 列表、搜索与筛选状态
src-tauri/src/commands/   Tauri 命令
src-tauri/src/services/   账户、验证码与加密逻辑
src-tauri/src/database/   SQLite 初始化
tests/                    使用合成数据的前端回归测试
doc/                      现有页面截图
```

## 许可证

Rust 包元数据声明为 MIT；仓库当前未附单独的 LICENSE 文件。

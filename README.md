# Google Auth Manager

Enhanced TOTP authentication manager for macOS built with Tauri, Rust, Next.js, and shadcn/ui.

## Screenshots

![Screenshot 1](doc/screenshot1.png)
![Screenshot 2](doc/screenshot2.png)

## Features

- 🔐 Secure TOTP code generation
- 📁 Smart group management
- 🔍 Quick search and filtering
- 🎨 Custom color tags
- 🔒 AES-256-GCM encryption
- 💾 Backup and restore
- 🎯 Master password protection
- ⚡ Real-time code updates

## Tech Stack

### Backend
- **Tauri** - Desktop application framework
- **Rust** - System programming language
- **SQLite** with SQLx - Database
- **AES-256-GCM** - Encryption
- **Argon2** - Password hashing
- **totp-lite** - TOTP generation

### Frontend
- **Next.js 14** - React framework
- **TypeScript** - Type safety
- **shadcn/ui** - UI components
- **Tailwind CSS** - Styling
- **Zustand** - State management
- **Lucide React** - Icons

## Prerequisites

- macOS 11.0 or higher
- Node.js 18+
- Rust 1.70+
- Xcode Command Line Tools

## Installation

```bash
# Install Xcode Command Line Tools
xcode-select --install

# Install Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# Clone repository
git clone <repository-url>
cd google-auth-tools

# Install dependencies
npm install

# Run in development mode
npm run tauri:dev
```

## Building for Production

```bash
# Build the app
npm run tauri:build

# The app bundle will be in src-tauri/target/release/bundle/
```

## Project Structure

```
google-auth-tools/
├── src/                      # Next.js frontend
│   ├── app/                  # Next.js app directory
│   ├── components/           # React components
│   │   ├── ui/              # shadcn/ui components
│   │   ├── layout/          # Layout components
│   │   └── accounts/        # Account-specific components
│   ├── lib/                 # Utilities
│   ├── store/               # State management
│   └── types/               # TypeScript types
├── src-tauri/               # Rust backend
│   ├── src/
│   │   ├── commands/        # Tauri commands
│   │   ├── database/        # Database layer
│   │   ├── models/          # Data models
│   │   ├── services/        # Business logic
│   │   └── main.rs          # Entry point
│   ├── Cargo.toml           # Rust dependencies
│   └── tauri.conf.json      # Tauri configuration
└── doc/                     # Documentation
```

## Security

- All secrets are encrypted using AES-256-GCM
- Master password protected with Argon2 hashing
- Local-only storage (no network transmission)
- Tauri security sandbox

## Development

### Frontend Development
```bash
npm run dev
```

### Backend Development
```bash
cd src-tauri
cargo build
cargo test
```

### Format Code
```bash
# Frontend
npm run lint

# Backend
cd src-tauri
cargo fmt
cargo clippy
```

## License

MIT

## Contributing

Contributions are welcome! Please read the contributing guidelines first.



xattr -cr /Applications/Google\ Auth\ Manager.app
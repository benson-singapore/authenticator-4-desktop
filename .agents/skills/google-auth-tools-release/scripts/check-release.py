#!/usr/bin/env python3
"""Read-only version and release-note contract validation, from repository root."""
import json
import pathlib
import re
import sys
import tomllib

tag = sys.argv[1] if len(sys.argv) == 2 else ""
if not re.fullmatch(r"v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)", tag):
    sys.exit("Expected an exact stable semver tag: vX.Y.Z")
version = tag[1:]
def read_json(path):
    return json.loads(pathlib.Path(path).read_text())
def read_toml(path):
    return tomllib.loads(pathlib.Path(path).read_text())
lock = read_json("package-lock.json")
cargo_lock = read_toml("src-tauri/Cargo.lock")
versions = {
    "package.json": read_json("package.json")["version"],
    "package-lock.json": lock["version"],
    "package-lock.json packages root": lock["packages"][""]["version"],
    "src-tauri/tauri.conf.json package.version": read_json("src-tauri/tauri.conf.json")["package"]["version"],
    "src-tauri/Cargo.toml": read_toml("src-tauri/Cargo.toml")["package"]["version"],
    "src-tauri/Cargo.lock": next(p["version"] for p in cargo_lock["package"] if p["name"] == "google-auth-manager"),
}
for source, actual in versions.items():
    if actual != version:
        sys.exit(f"Version mismatch: {source}={actual}, tag={tag}")
note = pathlib.Path("docs/update") / f"{tag}.md"
if not note.is_file() or not note.read_text().strip():
    sys.exit(f"Release blocked: required non-empty tag-committed note missing: {note}")
print(f"Validated {tag}: all version fields and {note}")

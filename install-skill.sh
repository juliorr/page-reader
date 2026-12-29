#!/usr/bin/env bash
# Installs the /page-reader skill for Claude Code, pointing it at this clone.
set -euo pipefail
root="$(cd "$(dirname "$0")" && pwd)"
target="$HOME/.claude/skills/page-reader"
skill="$(cat "$root/skill/SKILL.md")"
mkdir -p "$target"
printf '%s\n' "${skill//__PAGE_READER_DIR__/"$root"}" > "$target/SKILL.md"
echo "Installed $target/SKILL.md"

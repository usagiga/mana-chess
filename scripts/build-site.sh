#!/usr/bin/env bash
# mana-chess.html（Muse で作られたウィジェット本体）を site/shell.html に埋め込み、
# GitHub Pages 用の _site/index.html を生成する。
set -euo pipefail
cd "$(dirname "$0")/.."
out="${1:-_site}"
mkdir -p "$out"
awk -v widget="mana-chess.html" '
  /<!-- MANA_CHESS_WIDGET -->/ { while ((getline line < widget) > 0) print line; next }
  { print }
' site/shell.html > "$out/index.html"
echo "built $out/index.html"

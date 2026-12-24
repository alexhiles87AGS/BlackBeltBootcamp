#!/bin/bash
# Use the upstream universal release without compiling Homebrew on Intel runners.
set -euo pipefail
dir=$(mktemp -d)
cd "$dir"
curl --fail --location --retry 3 --max-time 120 -o xcodegen.zip https://github.com/yonaskolb/XcodeGen/releases/download/2.45.3/xcodegen.zip
echo '0c90f4d28ca57335f9fa78cf5bf6dabfe20a232036dabe36de2eef79cb7c0878  xcodegen.zip' | shasum -a 256 --check
unzip -q xcodegen.zip
binary=$(find "$dir" -type f -name xcodegen -print -quit)
test -n "$binary"
chmod +x "$binary"
"$binary" --version
dirname "$binary" >> "$GITHUB_PATH"

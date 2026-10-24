#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "Removing Android build outputs and native caches..."
rm -rf android/app/build android/app/.cxx android/build android/.gradle

echo "Removing Metro / temp logs (safe to delete)..."
rm -f android/compile_log.txt build_error.txt
rm -rf "$TMPDIR"/metro-* "$TMPDIR"/haste-* 2>/dev/null || true
rm -rf "$TMPDIR"/react-* 2>/dev/null || true

if [ -d ios/build ]; then
  rm -rf ios/build
fi
if [ -d ios/Pods ]; then
  echo "Skipping ios/Pods (run pod install after clean if needed)."
fi

echo "Done. Rebuild with: npm run android  or  npm run ios"

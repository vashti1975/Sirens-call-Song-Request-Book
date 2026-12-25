#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
root="$HOME/.siren-songbook/runtime"
version=v24.24.0
case "$(uname -m)" in
 x86_64) arch=x64; expected=dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937;;
 aarch64|arm64) arch=arm64; expected=b6f6681e3560e4d61ffbcd6686e25640624276f4b6b28015647bbeee0fb9a5a8;;
 *) echo "This setup supports Intel/AMD 64-bit and ARM64 Linux. The hosted Songbook itself works in a browser."; exit 1;;
esac
if [ ! -f "$PWD/setup.mjs" ] || [ ! -f "$PWD/dist/server/index.js" ]; then
 echo "Extract all the files from the Website Setup ZIP before running Install.sh."
 exit 1
fi
runtime="$root/node-$version-linux-$arch"
if [ ! -x "$runtime/bin/node" ]; then
 for tool in curl sha256sum tar; do
  if ! command -v "$tool" >/dev/null 2>&1; then
   echo "Missing $tool. Install it using your Linux distribution's normal software installer, then run setup again."
   exit 1
  fi
 done
 echo "Preparing the installer (first setup only)..."
 mkdir -p "$root"
 archive="$(mktemp)"
 trap 'rm -f "$archive"' EXIT
 curl --fail --location --proto '=https' "https://nodejs.org/dist/$version/node-$version-linux-$arch.tar.gz" -o "$archive"
 printf '%s  %s\n' "$expected" "$archive" | sha256sum -c -
 tar -xzf "$archive" -C "$root"
fi
"$runtime/bin/node" "$PWD/setup.mjs"

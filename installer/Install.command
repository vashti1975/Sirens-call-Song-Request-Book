#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
root="$HOME/.siren-songbook/runtime"
version=v24.24.0
case "$(uname -m)" in
 arm64) arch=arm64; expected=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14;;
 x86_64) arch=x64; expected=584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272;;
 *) echo "Unsupported Mac processor"; exit 1;;
esac
runtime="$root/node-$version-darwin-$arch"
if [ ! -x "$runtime/bin/node" ]; then
 echo "Preparing the installer (first setup only)..."
 mkdir -p "$root"
 archive="$(mktemp)"
 trap 'rm -f "$archive"' EXIT
 curl --fail --location --proto '=https' "https://nodejs.org/dist/$version/node-$version-darwin-$arch.tar.gz" -o "$archive"
 printf '%s  %s\n' "$expected" "$archive" | shasum -a 256 -c -
 tar -xzf "$archive" -C "$root"
fi
"$runtime/bin/node" "$PWD/setup.mjs"

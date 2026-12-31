#!/usr/bin/env bash
# 把 plugins/ 下每个插件打成 zip（内容放在 zip 根部），产物在仓库根目录。
set -e
cd "$(dirname "$0")/.."
for dir in plugins/*/; do
  id="$(basename "$dir")"
  rm -f "$id.zip"
  (cd "$dir" && zip -qr "../../$id.zip" . -x '.*')
  echo "built $id.zip"
done

#!/bin/sh
set -eu
cd "$(dirname "$0")"
. ./tools.sh
export npm_config_offline=true
case "${1:-fast}" in fast|full) ;; *) exit 2;; esac
node scripts/check.mjs
if [ "${1:-fast}" = full ]; then
  node scripts/recovery.mjs
  node scripts/browser.mjs
fi

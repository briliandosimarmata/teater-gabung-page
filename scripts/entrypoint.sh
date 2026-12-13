#!/bin/sh
set -eu
umask 077
if [ "${1:-}" = serve ]; then
  node dist/cli.mjs migrate
  node dist/cli.mjs seed
  exec node server.js
fi
exec "$@"

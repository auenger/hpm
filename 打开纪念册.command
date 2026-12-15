#!/bin/zsh
cd -- "${0:A:h}" || exit 1
if curl -fsS http://127.0.0.1:4177/api/local-status | node -e 'let s="";for await(const c of process.stdin)s+=c;process.exit(JSON.parse(s).mode==="local"?0:1)' --input-type=module >/dev/null 2>&1; then
  exec open http://127.0.0.1:4177/
fi
exec npm run dev:local -- --open

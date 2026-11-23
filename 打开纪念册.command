#!/bin/zsh
cd -- "${0:A:h}" || exit 1
if [[ -f editable/male-player.glb ]]; then
  if curl -fsS http://127.0.0.1:4177/theme/dressing.js >/dev/null 2>&1; then
    exec open http://127.0.0.1:4177/
  fi
  exec npm run dev:archive -- --open
fi
npm run build && exec npm run preview -- --open

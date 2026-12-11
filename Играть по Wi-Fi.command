#!/bin/zsh
set -eu
cd "${0:A:h}"
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo 'Для сервера нужен Node.js с npm: https://nodejs.org/'
  read '?Нажми Enter, чтобы закрыть окно.'; exit 1
fi
[[ -d relay/node_modules/ws ]] || npm ci --prefix relay --omit=dev
address=$(node -e "console.log(Object.values(require('node:os').networkInterfaces()).flat().find(x=>x.family==='IPv4'&&!x.internal&&!x.address.startsWith('169.254.'))?.address||'127.0.0.1')")
echo "Открой http://${address}:8787 на устройствах в той же сети."
echo 'Оставь окно открытым до конца гонки. Чтобы выключить сервер, нажми Ctrl+C.'
HOST=0.0.0.0 PORT=8787 node relay/server.cjs

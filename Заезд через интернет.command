#!/bin/zsh
set -eu
cd "${0:A:h}"
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo 'Установи Node.js с npm: https://nodejs.org/'
  read '?Нажми Enter, чтобы закрыть окно.'; exit 1
fi
echo 'На время заезда откроется публичный адрес только для игрового сервера.'
echo 'Закрой окно или нажми Ctrl+C, чтобы остановить его.'
temp=$(mktemp -d)
srv=''; tunnel=''
cleanup(){ [[ -z "$tunnel" ]] || kill "$tunnel" 2>/dev/null || true; [[ -z "$srv" ]] || kill "$srv" 2>/dev/null || true; rm -rf "$temp"; }
trap cleanup EXIT
trap 'exit 0' INT TERM HUP
[[ -d relay/node_modules/ws ]] || npm ci --prefix relay --omit=dev
FLAGHAUL_PORT_FILE="$temp/port" HOST=127.0.0.1 PORT=0 node relay/server.cjs & srv=$!
for i in {1..100}; do [[ -s "$temp/port" ]] && break; kill -0 "$srv" || exit 1; sleep 0.1; done
[[ -s "$temp/port" ]] || exit 1
touch "$temp/log"
ssh -F /dev/null -T -o IdentityAgent=none -o IdentityFile=none -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=10 -o ServerAliveInterval=20 -o ExitOnForwardFailure=yes -o UserKnownHostsFile="$temp/known-hosts" -o StrictHostKeyChecking=accept-new -R "80:127.0.0.1:$(cat "$temp/port")" nokey@localhost.run > "$temp/log" 2>&1 & tunnel=$!
host=''
for i in {1..90}; do
  host=$(sed -nE 's|.*https://([a-z0-9-]+\.app\.lhr\.life).*|\1|p' "$temp/log" | head -1)
  [[ -n "$host" ]] && break
  kill -0 "$tunnel" 2>/dev/null || break
  sleep 1
done
if [[ -z "$host" ]]; then  echo 'Сервис комнат не выдал временный адрес.'; exit 1; fi
echo 'Проверяю доступность игровой комнаты через интернет…'
ready=''
for i in {1..25}; do
 if [[ "$(curl -fsS --max-time 3 "https://$host/health" 2>/dev/null || true)" = ok ]]; then ready=1; break; fi
 sleep 1
done
[[ -n "$ready" ]] || { echo 'Временный сервер недоступен. Проверь интернет.'; exit 1; }
url="https://temarmz.github.io/flaghaul-rc/?roomServer=$host"
localUrl="http://127.0.0.1:$(cat "$temp/port")/?inviteServer=$host"
echo "Для ведущего: $localUrl"
echo "Для гостей: $url"
echo 'Открой ссылку → По сети → Создать комнату → Скопировать приглашение. Отправь приглашение другу.'
[[ "${FLAGHAUL_NO_OPEN:-}" = 1 ]] || open "$localUrl"
wait "$tunnel"

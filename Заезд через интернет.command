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
if command -v cloudflared >/dev/null; then bin=$(command -v cloudflared); else
  case $(uname -m) in
  arm64) arch=arm64; digest=898c3fbb9660b56c1badc03e9cb978e9c503c206dc9ce611126da681de726d60;;
  x86_64) arch=amd64; digest=09d1bf18ac1659e14d008e4111be2e312b0227173ace39f96219c8e1fa3bf5a7;;
  *) echo 'Неизвестный процессор Mac'; exit 1;; esac
  echo 'Загружаю и проверяю официальный клиент Cloudflare…'
  curl -fLsS --retry 2 -o "$temp/cf.tgz" "https://github.com/cloudflare/cloudflared/releases/download/2026.12.0/cloudflared-darwin-$arch.tgz"
  echo "$digest  $temp/cf.tgz" | shasum -a 256 -c -
  tar -xzf "$temp/cf.tgz" -C "$temp" cloudflared
  bin="$temp/cloudflared"
fi
FLAGHAUL_PORT_FILE="$temp/port" HOST=127.0.0.1 PORT=0 node relay/server.cjs & srv=$!
for i in {1..100}; do [[ -s "$temp/port" ]] && break; kill -0 "$srv" || exit 1; sleep 0.1; done
[[ -s "$temp/port" ]] || exit 1
"$bin" tunnel --no-autoupdate --url "http://127.0.0.1:$(cat "$temp/port")" > "$temp/log" 2>&1 & tunnel=$!
host=''
for i in {1..90}; do
  host=$(sed -nE 's|.*https://([a-z0-9-]+\.trycloudflare\.com).*|\1|p' "$temp/log" | head -1)
  [[ -n "$host" ]] && break
  kill -0 "$tunnel" 2>/dev/null || break
  sleep 1
done
if [[ -z "$host" ]]; then tail -8 "$temp/log"; echo 'Cloudflare не выдал временный адрес.'; exit 1; fi
echo 'Проверяю доступность игровой комнаты через интернет…'
ready=''
for i in {1..25}; do
 if [[ "$(curl -fsS --max-time 3 "https://$host/health" 2>/dev/null || true)" = ok ]]; then ready=1; break; fi
 sleep 1
done
[[ -n "$ready" ]] || { echo 'Временный сервер недоступен. Проверь интернет.'; exit 1; }
url="https://temarmz.github.io/flaghaul-rc/?roomServer=$host"
echo "$url"
echo 'Открой ссылку → По сети → Создать комнату → Скопировать приглашение. Отправь приглашение другу.'
[[ "${FLAGHAUL_NO_OPEN:-}" = 1 ]] || open "$url"
wait "$tunnel"

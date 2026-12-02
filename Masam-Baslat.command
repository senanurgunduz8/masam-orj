#!/bin/bash
# ─────────────────────────────────────────────────────────────
#  Masam'ı Başlat — Finder'da çift tıklayın.
#  API (5080), yapay zekâ servisi (8000) ve web arayüzünü (3000)
#  başlatır, hazır olunca tarayıcıda açar.
#  Durdurmak için: bu pencerede Ctrl+C ya da pencereyi kapatın.
# ─────────────────────────────────────────────────────────────

ROOT="$(cd "$(dirname "$0")" && pwd)/masam"
LOGS="$ROOT/.logs"
URL="http://localhost:3000"
export PATH="$HOME/.dotnet:/opt/homebrew/bin:/usr/local/bin:$PATH"
mkdir -p "$LOGS"

port_busy() { lsof -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }

echo ""
echo "  ███  Masam başlatılıyor…"
echo ""

if port_busy 3000 && port_busy 5080; then
  echo "  Masam zaten çalışıyor. Tarayıcıda açılıyor: $URL"
  [ -z "$MASAM_NO_OPEN" ] && open "$URL"
  exit 0
fi

for p in 3000 5080 8000; do
  if port_busy $p; then
    echo "  ⚠️  $p portu başka bir program tarafından kullanılıyor."
    echo "     Claude'un tarayıcı paneli açıksa kapatıp bu dosyayı tekrar çalıştırın."
    echo ""
    read -n 1 -s -r -p "  Kapatmak için bir tuşa basın…"
    exit 1
  fi
done

# Eksik kurulum varsa tamamla (ilk çalıştırma veya başka bilgisayar)
if [ ! -d "$ROOT/frontend-web/node_modules" ]; then
  echo "  • Web paketleri kuruluyor (ilk seferde birkaç dakika sürebilir)…"
  (cd "$ROOT/frontend-web" && npm ci --no-audit --no-fund) || { echo "  npm kurulumu başarısız."; exit 1; }
fi
if [ ! -x "$ROOT/ai-service-python/.venv/bin/uvicorn" ]; then
  echo "  • Python ortamı kuruluyor…"
  (cd "$ROOT/ai-service-python" && python3 -m venv .venv && .venv/bin/pip install -q -r requirements.txt) || { echo "  Python kurulumu başarısız."; exit 1; }
fi

PIDS=""
cleanup() {
  echo ""
  echo "  Masam durduruluyor…"
  for pid in $PIDS; do pkill -P "$pid" 2>/dev/null; kill "$pid" 2>/dev/null; done
  exit 0
}
trap cleanup INT TERM HUP EXIT

echo "  • API başlatılıyor        (log: masam/.logs/api.log)"
(cd "$ROOT/backend-dotnet/src/Masam.Api" && exec dotnet run) >"$LOGS/api.log" 2>&1 &
PIDS="$PIDS $!"

echo "  • Yapay zekâ servisi      (log: masam/.logs/ai.log)"
(cd "$ROOT/ai-service-python" && exec .venv/bin/uvicorn app.main:app --port 8000) >"$LOGS/ai.log" 2>&1 &
PIDS="$PIDS $!"

echo "  • Web arayüzü             (log: masam/.logs/web.log)"
(cd "$ROOT/frontend-web" && exec npm run dev) >"$LOGS/web.log" 2>&1 &
PIDS="$PIDS $!"

printf "  Hazırlanıyor"
for i in $(seq 1 120); do
  if curl -s -o /dev/null "http://localhost:5080/api/auth/demo-users" && curl -s -o /dev/null "$URL/login"; then
    echo ""
    echo ""
    echo "  ✅ Masam hazır: $URL"
    echo "     Durdurmak için bu pencerede Ctrl+C basın ya da pencereyi kapatın."
    echo ""
    [ -z "$MASAM_NO_OPEN" ] && open "$URL"
    break
  fi
  printf "."
  sleep 2
  if [ "$i" = "120" ]; then
    echo ""
    echo "  ❌ Servisler 4 dakikada açılamadı. Ayrıntı için masam/.logs klasöründeki loglara bakın."
  fi
done

wait

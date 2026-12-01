# Agent Hub — Çağrı Merkezi Operasyon, Koçluk ve Etkileşim Ekosistemi

PRD v2.0'a göre kurulmuş hibrit mikroservis: **.NET 8** çekirdek backend, **Python (FastAPI)** AI koçluk servisi, **Next.js 15 + Tailwind** arayüz (Stitch tasarım token'larıyla).

```
agent-hub/
├── backend-dotnet/          .NET 8 — Clean Architecture + CQRS (MediatR) + DDD
│   └── src/
│       ├── AgentHub.Domain          Entity'ler, enum'lar, integration event'ler
│       ├── AgentHub.Application     CQRS handler'ları, RBAC/ABAC erişim matrisi, oyunlaştırma kural motoru
│       ├── AgentHub.Infrastructure  EF Core (PostgreSQL/SQLite), seed, RabbitMQ, Redis, AI istemcisi
│       └── AgentHub.Api             Controller'lar, JWT, SignalR hub
├── ai-service-python/       FastAPI + Pydantic v2 — koçluk analizi, NBA, NLP moderasyon, event consumer
├── frontend-web/            Next.js 15 (App Router) + Tailwind 3 + SignalR client
└── docker-compose.yml       PostgreSQL 16, Redis 7, RabbitMQ 3.13 + 3 servis
```

## Hızlı başlangıç

### A) Docker ile (tam yığın: Postgres + Redis + RabbitMQ)
```bash
docker compose up --build
```
→ http://localhost:3000 · API/Swagger http://localhost:5080/swagger · RabbitMQ UI http://localhost:15672 (guest/guest)

### B) Docker'sız yerel geliştirme (SQLite + bellek-içi event bus)
```bash
# 1) API (ilk açılışta şema + seed verisi oluşturulur)
cd backend-dotnet/src/AgentHub.Api && dotnet run          # :5080
# 2) AI servisi
cd ai-service-python && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --port 8000                # :8000
# 3) Web
cd frontend-web && npm install && npm run dev             # :3000
```
Redis / RabbitMQ bağlantı dizesi boşsa DB tabanlı liderlik tablosu ve loglayan event bus kullanılır. AI servisi kapalıysa .NET tarafı kural tabanlı fallback'e düşer.

## Demo kullanıcıları (rol simülasyonu)
Demo modunda (`Auth:Mode=Demo`) sicil no yeterlidir; kenar çubuğundaki **Rol Görünümü** ile anında geçiş yapılır.

| Sicil | Kişi | Rol | Görünürlük |
|---|---|---|---|
| A1001 | Elif Yılmaz | Müşteri Temsilcisi | Sadece kendi verisi |
| TL100 | Burak Demir | Takım Lideri | Kredi Kartı Ekibi (6 MT) |
| P001 | Selin Kaya | Planlama | Tüm org. (KPI salt okunur), vardiya tam yetki, koçluk **yok** |
| Q001 | Mert Aydın | Kalite & Eğitim | İstanbul Bölgesi sorumluluk alanı |
| HQ001 | Zeynep Arslan | Genel Merkez | Tüm organizasyon |

Sıfırdan seed için: `rm backend-dotnet/src/AgentHub.Api/agenthub.db*`.

## PRD kapsamı

| Modül | Uygulanan |
|---|---|
| §3 Yetki matrisi | `AccessPolicy` (modül × rol → Self/Team/Scope/All) + `AccessScope` (OrgTree alt-ağaç); her handler kapsam kontrolü yapar |
| M1 MT Hub | Önceliklendirilmiş aksiyon akışı, KPI karnesi + What-If, Python NBA önerileri |
| M2 WFM Bridge | Vardiya/mola takvimi, izin/mazeret/mola kaydırma, aynı yetkinlik grubunda **takas pazarı**, TL → Planlama iki aşamalı onay, onayda takvimin otomatik güncellenmesi, **Eğitim Slotu İhtiyacı** + SLA riskine göre slot önerisi |
| M3 AI Koçluk | Değerlendirme → Python zayıf kriter tespiti → otomatik mikro-eğitim ataması + taslak gelişim önerisi → MT "Anladım / Uygulayacağım" imzası; 2-4 dk kart oynatıcı + 3 soruluk quiz (cevaplar sunucuda) |
| M4 İletişim & Topluluk | Hedefli duyuru (birim / yetkinlik grubu), kritik duyuruda zorunlu onay + audit trail, okundu takibi; Kudos duvarı, AI moderasyonu (kart no Luhn, TCKN checksum, IBAN → **engel**; agresif dil → TL onayı), anonim Nabız (n<3 gizlenir) + tükenmişlik uyarısı |
| M5 Oyunlaştırma | XP/Coin append-only ledger, seviye & rozetler, 5 günlük seri bonusu, takım ligi, Redis sorted-set liderlik tablosu, operasyonel ödül kataloğu + onay/iade akışı |
| Gerçek zamanlı | SignalR (WebSocket) — kullanıcı/rol grupları, anlık bildirim ve akış yenileme |
| Event bus | `agenthub.events` topic exchange; Python `CoachingEvaluated` / `TrainingCompleted` ile yetkinlik profili tutar (`GET /v1/competency/{id}`) |

## Testler
```bash
cd ai-service-python && .venv/bin/python -m pytest -q
cd backend-dotnet && dotnet build
cd frontend-web && npx tsc --noEmit && npm run build
```

## Canlıya çıkmadan önce (bilinçli olarak MVP dışı)
- **LDAP/AD bağlama**: `DirectoryAuthenticator` içinde `Auth:Mode=Ldap` dalı yer tutucudur; şu an LDAP modunda girişler reddedilir.
- **EF Migrations**: Şema `EnsureCreated` ile kuruluyor; ilk prod sürümünden önce `dotnet ef migrations` geçilmeli.
- **PostgreSQL RLS**: Satır bazlı yetki şu an uygulama katmanında; DB seviyesinde RLS politikaları ikinci savunma hattı olarak eklenmeli.
- **Transactional outbox**: RabbitMQ yayını commit sonrası best-effort; garanti teslim için outbox deseni.
- **JWT anahtarı**: `appsettings.json` içindeki imza anahtarı yalnızca geliştirme içindir — secret store'a taşınmalı.
- Faz 4: ACD/WFM gerçek zamanlı entegrasyonu ve RAG tabanlı bilgi asistanı.

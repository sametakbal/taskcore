# TaskCore v2 — Workspace & Kanban Project Management

TaskCore, modernize edilmiş **Go (Chi + pgx/v5 + sqlc + PostgreSQL)** backend ve **React + TypeScript + Tailwind CSS v4 + @dnd-kit** frontend ile yeniden inşa edilmiş bir proje ve görev yönetim sistemidir.

> Eski ASP.NET Core 3.1 sürümü **`legacy`** branch'inde korunmaktadır (`git checkout legacy`).

## Tech Stack
- **Backend (`apps/api`):** Go, Chi Router, pgx/v5 connection pool, `sqlc` tip güvenli SQL sorguları, Argon2id parola hashleme, `HttpOnly` session cookie kimlik doğrulama
- **Frontend (`apps/web`):** React 19, Vite, TypeScript, Tailwind CSS v4, TanStack Query, `@dnd-kit` sürükle-bırak Kanban, Recharts istatistik grafikleri
- **Veritabanı:** PostgreSQL 17 (`docker-compose.yml` ile)

## Faz 1 Özellikleri
- Güvenli kayıt, giriş, çıkış, profil & parola yönetimi (Argon2id + HttpOnly cookie + CSRF origin koruması)
- Çoklu Workspace (özel/kilitli alanlar, renk kodlama) ve Proje yönetimi
- 4 kolonlu sürükle-bırak Kanban Board (`To Do`, `In Progress`, `Review`, `Completed`) + List View
- Görev detayları: alt görevler (ilerleme çubuğu), atanan üyeler, hedef tarih, yorumlar
- **GitHub Entegrasyonu:** AES-256-GCM şifreli Personal Access Token bağlantısı, Repository Issues & GitHub Projects v2 import/sync, kartlarda `#issue` rozeti, `Completed` ↔ Issue Close/Reopen çift yönlü senkronizasyon, TaskCore'dan direkt GitHub Issue açma
- **Jira Entegrasyonu:** AES-256-GCM şifreli Jira Cloud / Data Center API Token bağlantısı, Jira projelerini listeleme, JQL filtresiyle issue/subtask/duedate import & sync, kartlarda `PROJ-42` rozeti
- Ekip üyesi arama, workspace daveti gönderme ve bildirim panelinden kabul/reddetme
- İstatistikler: proje bazlı tamamlanma yüzdeleri ve son 7 gün tamamlanan görev grafiği

## Tek Komutla Çalıştırma

PostgreSQL (Docker Compose), Go API ve React arayüzünü tek terminalden başlatmak için:

```bash
./start.sh
```

> **Demo hesap:** `sara@taskcore.dev` / `Password123!`
> **Frontend:** `http://localhost:5173` · **API:** `http://localhost:8080/api/health`

## Yararlı Komutlar
- `make sqlc` — `apps/api/queries/*.sql` değişikliklerinden sonra Go kodunu yeniden üretir
- `make test` — Go testlerini çalıştırır
- `make build` — Hem API hem Frontend production build alır

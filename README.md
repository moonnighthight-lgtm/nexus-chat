# NexusChat

Platform komunikasi all-in-one: chat real-time 1-on-1 & grup, sistem pertemanan dengan Unique ID, server & channel (seperti Discord), panggilan voice/video WebRTC dengan screen sharing, upload file ke R2 — dibangun di **Cloudflare Workers + Hono + D1 + Durable Objects + R2**, dengan frontend React + Vite bertema Dark Cyber-Glassmorphism.

## Fitur

- **Auth**: Google OAuth + Email/Password, session JWT (HttpOnly cookie + Bearer)
- **Unique ID otomatis** format `#NX-XXXX`
- **Pertemanan**: cari by Unique ID/email, request, accept, reject, block
- **Presence real-time**: Online / Idle / Do Not Disturb / Offline
- **Chat 1-on-1 & grup** real-time via Durable Objects (WebSocket)
- **Status pesan**: terkirim, dibaca (last_read_at), typing indicator
- **Reply, Edit, Delete** pesan + **reaksi emoji**
- **Upload**: gambar, video, voice note, dokumen (maks 50MB) ke R2 + preview
- **Server & channel** text/voice (Discord-style)
- **Voice & video call 1-on-1** (WebRTC, signaling via Durable Object) + mute mic, off camera, **screen sharing**
- **Keamanan**: rate limiting, CORS ketat, sanitasi XSS, prepared statements, validasi MIME & ukuran file

## Prasyarat

- Node.js 18+
- Akun Cloudflare (gratis) + [wrangler](https://developers.cloudflare.com/workers/)

## Setup

```bash
# 1. Install dependensi
cd nexus-chat
npm install
npm --prefix frontend install

# 2. Buat resource Cloudflare
wrangler d1 create nexuschat-db          # salin database_id ke wrangler.toml
wrangler r2 bucket create nexuschat-files

# 3. Buat tabel D1
npm run db:migrate          # lokal
npm run db:migrate:remote   # produksi

# 4. Isi secret
cp .dev.vars.example .dev.vars   # untuk lokal, lalu edit
# Untuk produksi:
wrangler secret put JWT_SECRET
wrangler secret put GOOGLE_CLIENT_ID
wrangler secret put GOOGLE_CLIENT_SECRET
```

## Setup Google OAuth

1. Buka [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials).
2. **Create Credentials → OAuth client ID → Web application**.
3. Tambahkan **Authorized redirect URIs**:
   - Lokal: `http://localhost:8787/api/auth/google/callback`
   - Produksi: `https://nexuschat.<subdomain-anda>.workers.dev/api/auth/google/callback`
4. Salin **Client ID** dan **Client Secret** ke `.dev.vars` (lokal) atau `wrangler secret put` (produksi).
5. Update `APP_URL` dan `GOOGLE_REDIRECT_URI` di `wrangler.toml` sesuai domain Anda.

## Jalankan Lokal

```bash
# Terminal 1 — backend
npm run dev                  # http://localhost:8787

# Terminal 2 — frontend
npm run dev:fe               # http://localhost:5173 (proxy /api → 8787)
```

Buka http://localhost:5173, daftar akun, lalu tambahkan teman dengan Unique ID `#NX-XXXX`.

## Deploy

```bash
npm run deploy   # build frontend + wrangler deploy
```

Setelah deploy, jalankan migrasi remote (`npm run db:migrate:remote`) dan pasang secret produksi. Aplikasi tersedia di `https://nexuschat.<subdomain>.workers.dev`.

## Struktur

```
nexus-chat/
├── wrangler.toml            # binding D1, R2, Durable Objects
├── schema.sql               # skema D1 lengkap
├── src/
│   ├── index.ts             # entry Hono + routing + WebSocket
│   ├── types.ts
│   ├── middleware/          # auth, rate limit
│   ├── routes/              # auth, users, friends, chat, servers, files
│   ├── durable-objects/     # ChatRoom (real-time + signaling), Presence
│   └── utils/               # jwt, password, r2, validation
└── frontend/                # React + Vite + Tailwind + Framer Motion
```

## Catatan

- Panggilan WebRTC di belakang NAT simetris membutuhkan TURN server (mis. Cloudflare Calls TURN); saat ini hanya STUN Google yang dipakai.
- Rate limiting bersifat per-isolate; untuk produksi skala besar gunakan [Cloudflare Rate Limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/).

import { Hono } from 'hono'
import type { Env, UserRow } from '../types'
import { signSession } from '../utils/jwt'
import { hashPassword, verifyPassword } from '../utils/password'
import { genUniqueId, isEmail, isPasswordStrong, uuid } from '../utils/validation'

function setSessionCookie(c: { header: (n: string, v: string) => void }, token: string, secure: boolean) {
  c.header(
    'Set-Cookie',
    `nx_session=${token}; HttpOnly; Path=/; Max-Age=${60 * 60 * 24 * 30}; SameSite=Lax${secure ? '; Secure' : ''}`
  )
}

async function findUserByEmail(env: Env, email: string): Promise<UserRow | null> {
  return (await env.DB.prepare(`SELECT * FROM users WHERE email = ?1`).bind(email.toLowerCase()).first<UserRow>()) ?? null
}

async function createUser(env: Env, opts: {
  email: string
  displayName: string
  passwordHash: string | null
  googleSub: string | null
  avatarUrl: string | null
}): Promise<UserRow> {
  const { results } = await env.DB.prepare(`SELECT unique_id FROM users`).all<{ unique_id: string }>()
  const existing = new Set((results ?? []).map((r) => r.unique_id))
  const uniqueId = genUniqueId(existing)

  const id = uuid()
  await env.DB.prepare(
    `INSERT INTO users (id, unique_id, email, password_hash, google_sub, display_name, avatar_url, status, last_seen_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'online', ?8)`
  )
    .bind(id, uniqueId, opts.email.toLowerCase(), opts.passwordHash, opts.googleSub, opts.displayName, opts.avatarUrl, Math.floor(Date.now() / 1000))
    .run()

  const u = await env.DB.prepare(`SELECT * FROM users WHERE id = ?1`).bind(id).first<UserRow>()
  if (!u) throw new Error('Gagal membuat akun')
  return u
}

export const authRoutes = new Hono<{ Bindings: Env }>()

// --- Email / Password ---
authRoutes.post('/register', async (c) => {
  const body = await c.req.json<{ email?: string; password?: string; display_name?: string }>()
  const email = (body.email ?? '').trim().toLowerCase()
  const password = body.password ?? ''
  const displayName = (body.display_name ?? '').trim() || email.split('@')[0]

  if (!isEmail(email)) return c.json({ error: 'Email tidak valid' }, 400)
  if (!isPasswordStrong(password)) return c.json({ error: 'Password minimal 8 karakter' }, 400)

  const existing = await findUserByEmail(c.env, email)
  if (existing) return c.json({ error: 'Email sudah terdaftar' }, 409)

  const hash = await hashPassword(password)
  const user = await createUser(c.env, { email, displayName, passwordHash: hash, googleSub: null, avatarUrl: null })
  const token = await signSession(c.env, user.id)
  setSessionCookie(c, token, new URL(c.req.url).protocol === 'https:')
  return c.json({ token, user: { id: user.id, unique_id: user.unique_id, display_name: user.display_name } })
})

authRoutes.post('/login', async (c) => {
  const body = await c.req.json<{ email?: string; password?: string }>()
  const email = (body.email ?? '').trim().toLowerCase()
  const password = body.password ?? ''

  const user = await findUserByEmail(c.env, email)
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return c.json({ error: 'Email atau password salah' }, 401)
  }

  await c.env.DB.prepare(`UPDATE users SET status = 'online', last_seen_at = ?2 WHERE id = ?1`)
    .bind(user.id, Math.floor(Date.now() / 1000))
    .run()

  const token = await signSession(c.env, user.id)
  setSessionCookie(c, token, new URL(c.req.url).protocol === 'https:')
  return c.json({ token, user: { id: user.id, unique_id: user.unique_id, display_name: user.display_name } })
})

// --- Google OAuth ---
authRoutes.get('/google', (c) => {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.searchParams.set('client_id', c.env.GOOGLE_CLIENT_ID)
  url.searchParams.set('redirect_uri', c.env.GOOGLE_REDIRECT_URI)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', 'openid email profile')
  url.searchParams.set('state', crypto.randomUUID())
  return c.redirect(url.toString())
})

authRoutes.get('/google/callback', async (c) => {
  const code = c.req.query('code')
  if (!code) return c.json({ error: 'Kode OAuth tidak ada' }, 400)

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: c.env.GOOGLE_CLIENT_ID,
      client_secret: c.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: c.env.GOOGLE_REDIRECT_URI,
      grant_type: 'authorization_code',
    }),
  })
  if (!tokenRes.ok) return c.json({ error: 'Gagal menukar kode OAuth' }, 401)

  const { access_token } = (await tokenRes.json()) as { access_token: string }
  const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${access_token}` },
  })
  if (!infoRes.ok) return c.json({ error: 'Gagal mengambil profil Google' }, 401)

  const info = (await infoRes.json()) as { sub: string; email: string; name?: string; picture?: string }
  let user = await findUserByEmail(c.env, info.email)

  if (!user) {
    user = await createUser(c.env, {
      email: info.email,
      displayName: info.name ?? info.email.split('@')[0],
      passwordHash: null,
      googleSub: info.sub,
      avatarUrl: info.picture ?? null,
    })
  }

  const token = await signSession(c.env, user.id)
  setSessionCookie(c, token, true)
  return c.redirect(`${c.env.APP_URL}/login?token=${encodeURIComponent(token)}`)
})

authRoutes.post('/logout', (c) => {
  c.header('Set-Cookie', 'nx_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax')
  return c.json({ ok: true })
})

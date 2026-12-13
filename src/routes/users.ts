import { Hono } from 'hono'
import type { Env, PublicUser, UserRow } from '../types'

export function publicUser(u: UserRow): PublicUser {
  return {
    id: u.id,
    unique_id: u.unique_id,
    display_name: u.display_name,
    avatar_url: u.avatar_url,
    bio: u.bio,
    status: u.status,
  }
}

export async function getUser(env: Env, id: string): Promise<UserRow | null> {
  return (await env.DB.prepare('SELECT * FROM users WHERE id = ?1').bind(id).first<UserRow>()) ?? null
}

export async function requireUser(env: Env, id: string): Promise<UserRow> {
  const u = await getUser(env, id)
  if (!u) throw new Error('USER_NOT_FOUND')
  return u
}

export const usersRoutes = new Hono<{ Bindings: Env; Variables: { userId: string } }>()

usersRoutes.get('/me', async (c) => {
  try {
    const u = await getUser(c.env, c.get('userId'))
    if (!u) return c.json({ error: 'Pengguna tidak ditemukan' }, 404)
    return c.json({ user: { ...publicUser(u), email: u.email, created_at: u.created_at } })
  } catch (err) {
    console.error('users GET /me:', err)
    return c.json({ error: 'Gagal memuat profil' }, 500)
  }
})

usersRoutes.patch('/me', async (c) => {
  try {
    let body: {
      display_name?: string
      bio?: string
      avatar_url?: string | null
      status?: string
    }
    try {
      body = await c.req.json()
    } catch {
      return c.json({ error: 'Body JSON tidak valid' }, 400)
    }

    const userId = c.get('userId')
    const sets: string[] = []
    const vals: (string | null)[] = []
    let i = 1

    if (typeof body.display_name === 'string' && body.display_name.trim()) {
      sets.push(`display_name = ?${i++}`)
      vals.push(body.display_name.trim().slice(0, 50))
    }

    if (typeof body.bio === 'string') {
      sets.push(`bio = ?${i++}`)
      vals.push(body.bio.slice(0, 280))
    }

    // avatar_url: path /api/files/:id, URL http(s), atau null (hapus)
    // Data URL panjang ditolak agar tidak meledakkan baris D1 — upload dulu lewat /api/files
    if (body.avatar_url === null) {
      sets.push(`avatar_url = ?${i++}`)
      vals.push(null)
    } else if (typeof body.avatar_url === 'string') {
      const av = body.avatar_url.trim()
      if (av.startsWith('data:')) {
        return c.json(
          {
            error:
              'Jangan kirim data URL langsung. Unggah foto lewat /api/files lalu simpan path /api/files/:id',
          },
          400
        )
      }
      if (av.length > 500) {
        return c.json({ error: 'avatar_url terlalu panjang' }, 400)
      }
      sets.push(`avatar_url = ?${i++}`)
      vals.push(av || null)
    }

    if (body.status && ['online', 'idle', 'dnd', 'offline'].includes(body.status)) {
      sets.push(`status = ?${i++}`)
      vals.push(body.status)
    }

    if (!sets.length) return c.json({ error: 'Tidak ada perubahan' }, 400)

    const sql = `UPDATE users SET ${sets.join(', ')} WHERE id = ?${i}`
    await c.env.DB.prepare(sql).bind(...vals, userId).run()

    const u = await getUser(c.env, userId)
    return c.json({ user: u ? publicUser(u) : null })
  } catch (err) {
    console.error('users PATCH /me:', err)
    return c.json(
      { error: err instanceof Error ? err.message : 'Gagal menyimpan profil' },
      500
    )
  }
})

usersRoutes.get('/search', async (c) => {
  try {
    const raw = (c.req.query('q') ?? '').trim()
    if (raw.length < 2) return c.json({ users: [] })

    const userId = c.get('userId')
    const q = raw.toLowerCase()
    const qWithHash = q.startsWith('#') ? q : `#${q}`
    const qWithoutHash = q.startsWith('#') ? q.slice(1) : q

    const { results } = await c.env.DB.prepare(
      `SELECT id, unique_id, display_name, avatar_url, bio, status FROM users
       WHERE id != ?1 AND (
         LOWER(unique_id) = ?2 OR LOWER(unique_id) = ?3 OR
         LOWER(email) = ?2 OR LOWER(email) = ?3 OR
         LOWER(display_name) LIKE ?4
       )
       LIMIT 20`
    )
      .bind(userId, q, qWithHash, `%${qWithoutHash}%`)
      .all<PublicUser>()

    return c.json({ users: results ?? [] })
  } catch (err) {
    console.error('users GET /search:', err)
    return c.json({ users: [] })
  }
})

usersRoutes.get('/:id', async (c) => {
  try {
    const u = await getUser(c.env, c.req.param('id'))
    if (!u) return c.json({ error: 'Tidak ditemukan' }, 404)
    return c.json({ user: publicUser(u) })
  } catch (err) {
    console.error('users GET /:id:', err)
    return c.json({ error: 'Gagal memuat pengguna' }, 500)
  }
})

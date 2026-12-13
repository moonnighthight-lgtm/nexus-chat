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
  const u = await getUser(c.env, c.get('userId'))
  if (!u) return c.json({ error: 'Pengguna tidak ditemukan' }, 404)
  return c.json({ user: { ...publicUser(u), email: u.email, created_at: u.created_at } })
})

usersRoutes.patch('/me', async (c) => {
  const body = await c.req.json<{ display_name?: string; bio?: string; avatar_url?: string | null; status?: string }>()
  const userId = c.get('userId')

  const sets: string[] = []
  const vals: (string | null)[] = []
  if (typeof body.display_name === 'string' && body.display_name.trim()) {
    sets.push('display_name = ?')
    vals.push(body.display_name.trim().slice(0, 50))
  }
  if (typeof body.bio === 'string') {
    sets.push('bio = ?')
    vals.push(body.bio.slice(0, 280))
  }
  if (body.avatar_url === null || typeof body.avatar_url === 'string') {
    sets.push('avatar_url = ?')
    vals.push(body.avatar_url)
  }
  if (body.status && ['online', 'idle', 'dnd', 'offline'].includes(body.status)) {
    sets.push('status = ?')
    vals.push(body.status)
  }
  if (!sets.length) return c.json({ error: 'Tidak ada perubahan' }, 400)

  await c.env.DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, userId).run()
  const u = await getUser(c.env, userId)
  return c.json({ user: u ? publicUser(u) : null })
})

usersRoutes.get('/search', async (c) => {
  const q = (c.req.query('q') ?? '').trim().toLowerCase()
  if (q.length < 2) return c.json({ users: [] })
  const userId = c.get('userId')

  const { results } = await c.env.DB.prepare(
    `SELECT id, unique_id, display_name, avatar_url, bio, status FROM users
     WHERE id != ?1 AND (LOWER(unique_id) = ?2 OR LOWER(email) = ?2 OR LOWER(display_name) LIKE ?3)
     LIMIT 20`
  )
    .bind(userId, q, `%${q}%`)
    .all<PublicUser>()

  return c.json({ users: results ?? [] })
})

usersRoutes.get('/:id', async (c) => {
  const u = await getUser(c.env, c.req.param('id'))
  if (!u) return c.json({ error: 'Tidak ditemukan' }, 404)
  return c.json({ user: publicUser(u) })
})

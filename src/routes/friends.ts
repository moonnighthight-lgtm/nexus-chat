import { Hono } from 'hono'
import type { Env, PublicUser } from '../types'
import { getUser, publicUser } from './users'
import { uuid } from '../utils/validation'

type FriendRow = {
  id: string
  requester_id: string
  addressee_id: string
  status: 'pending' | 'accepted' | 'blocked'
}

async function listFriends(env: Env, userId: string) {
  const { results } = await env.DB.prepare(
    `SELECT f.*, CASE WHEN f.requester_id = ?1 THEN f.addressee_id ELSE f.requester_id END AS other_id
     FROM friendships f
     WHERE (f.requester_id = ?1 OR f.addressee_id = ?1) AND f.status IN ('pending','accepted')`
  )
    .bind(userId)
    .all<FriendRow & { other_id: string }>()

  const friends = await Promise.all(
    (results ?? []).map(async (f) => {
      const other = await getUser(env, f.other_id)
      if (!other) return null
      return {
        ...publicUser(other),
        friendshipStatus: f.status,
        direction: f.requester_id === userId ? 'outgoing' : 'incoming',
        friendshipId: f.id,
      }
    })
  )
  return friends.filter(Boolean) as (PublicUser & {
    friendshipStatus: 'pending' | 'accepted'
    direction: 'incoming' | 'outgoing'
    friendshipId: string
  })[]
}

async function areFriends(env: Env, a: string, b: string): Promise<boolean> {
  const row = await env.DB.prepare(
    `SELECT 1 FROM friendships WHERE status = 'accepted' AND
     ((requester_id = ?1 AND addressee_id = ?2) OR (requester_id = ?2 AND addressee_id = ?1))`
  )
    .bind(a, b)
    .first()
  return !!row
}

export { areFriends }

export const friendsRoutes = new Hono<{ Bindings: Env; Variables: { userId: string } }>()

friendsRoutes.get('/', async (c) => {
  return c.json({ friends: await listFriends(c.env, c.get('userId')) })
})

friendsRoutes.get('/blocked', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT addressee_id AS other_id FROM friendships WHERE requester_id = ?1 AND status = 'blocked'`
  )
    .bind(c.get('userId'))
    .all<{ other_id: string }>()
  const blocked = await Promise.all((results ?? []).map((r) => getUser(c.env, r.other_id)))
  return c.json({ blocked: blocked.filter(Boolean).map((u) => publicUser(u!)) })
})

friendsRoutes.post('/request', async (c) => {
  const { user_id } = await c.req.json<{ user_id: string }>()
  const me = c.get('userId')
  if (!user_id || user_id === me) return c.json({ error: 'Target tidak valid' }, 400)

  const target = await getUser(c.env, user_id)
  if (!target) return c.json({ error: 'Pengguna tidak ditemukan' }, 404)

  const existing = await c.env.DB.prepare(
    `SELECT * FROM friendships WHERE (requester_id = ?1 AND addressee_id = ?2) OR (requester_id = ?2 AND addressee_id = ?1)`
  )
    .bind(me, user_id)
    .first<FriendRow>()

  if (existing?.status === 'blocked') return c.json({ error: 'Tidak dapat menambahkan' }, 403)
  if (existing) return c.json({ error: 'Permintaan sudah ada' }, 409)

  await c.env.DB.prepare(`INSERT INTO friendships (id, requester_id, addressee_id, status) VALUES (?1, ?2, ?3, 'pending')`)
    .bind(uuid(), me, user_id)
    .run()
  return c.json({ ok: true })
})

friendsRoutes.post('/:friendshipId/accept', async (c) => {
  const id = c.req.param('friendshipId')
  const me = c.get('userId')
  const r = await c.env.DB.prepare(`UPDATE friendships SET status = 'accepted' WHERE id = ?1 AND addressee_id = ?2`)
    .bind(id, me)
    .run()
  if (!r.meta.changes) return c.json({ error: 'Tidak ditemukan' }, 404)
  return c.json({ ok: true })
})

friendsRoutes.post('/:friendshipId/reject', async (c) => {
  const id = c.req.param('friendshipId')
  const me = c.get('userId')
  await c.env.DB.prepare(`DELETE FROM friendships WHERE id = ?1 AND addressee_id = ?2 AND status = 'pending'`)
    .bind(id, me)
    .run()
  return c.json({ ok: true })
})

friendsRoutes.post('/:userId/block', async (c) => {
  const me = c.get('userId')
  const other = c.req.param('userId')
  if (other === me) return c.json({ error: 'Tidak valid' }, 400)

  const existing = await c.env.DB.prepare(
    `SELECT * FROM friendships WHERE (requester_id = ?1 AND addressee_id = ?2) OR (requester_id = ?2 AND addressee_id = ?1)`
  )
    .bind(me, other)
    .first<FriendRow>()

  if (existing) {
    await c.env.DB.prepare(`UPDATE friendships SET status = 'blocked', requester_id = ?3 WHERE id = ?1`)
      .bind(existing.id, me, me)
      .run()
  } else {
    await c.env.DB.prepare(`INSERT INTO friendships (id, requester_id, addressee_id, status) VALUES (?1, ?2, ?3, 'blocked')`)
      .bind(uuid(), me, other)
      .run()
  }
  return c.json({ ok: true })
})

friendsRoutes.post('/:userId/unblock', async (c) => {
  const me = c.get('userId')
  const other = c.req.param('userId')
  await c.env.DB.prepare(`DELETE FROM friendships WHERE requester_id = ?1 AND addressee_id = ?2 AND status = 'blocked'`)
    .bind(me, other)
    .run()
  return c.json({ ok: true })
})

friendsRoutes.delete('/:userId', async (c) => {
  const me = c.get('userId')
  const other = c.req.param('userId')
  await c.env.DB.prepare(
    `DELETE FROM friendships WHERE status IN ('pending','accepted') AND
     ((requester_id = ?1 AND addressee_id = ?2) OR (requester_id = ?2 AND addressee_id = ?1))`
  )
    .bind(me, other)
    .run()
  return c.json({ ok: true })
})

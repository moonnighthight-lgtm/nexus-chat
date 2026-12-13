import { Hono } from 'hono'
import type { Env, ChannelRow, ServerRow } from '../types'
import { uuid, sanitizeText } from '../utils/validation'

export const serversRoutes = new Hono<{ Bindings: Env; Variables: { userId: string } }>()

serversRoutes.get('/', async (c) => {
  const me = c.get('userId')
  const { results } = await c.env.DB.prepare(
    `SELECT s.*, sm.role FROM servers s JOIN server_members sm ON sm.server_id = s.id AND sm.user_id = ?1
     ORDER BY s.created_at ASC`
  )
    .bind(me)
    .all<ServerRow & { role: string }>()
  return c.json({ servers: results ?? [] })
})

serversRoutes.post('/', async (c) => {
  const me = c.get('userId')
  const { name } = await c.req.json<{ name: string }>()
  const clean = sanitizeText(name ?? '', 60)
  if (!clean.trim()) return c.json({ error: 'Nama server wajib' }, 400)

  const id = uuid()
  const channelId = uuid()
  const voiceId = uuid()
  await c.env.DB.batch([
    c.env.DB.prepare(`INSERT INTO servers (id, name, owner_id) VALUES (?1, ?2, ?3)`).bind(id, clean, me),
    c.env.DB.prepare(`INSERT INTO server_members (server_id, user_id, role) VALUES (?1, ?2, 'owner')`).bind(id, me),
    c.env.DB.prepare(`INSERT INTO channels (id, server_id, name, type, position) VALUES (?1, ?2, 'umum', 'text', 0)`).bind(channelId, id),
    c.env.DB.prepare(`INSERT INTO channels (id, server_id, name, type, position) VALUES (?1, ?2, 'Voice Umum', 'voice', 1)`).bind(voiceId, id),
    // Buat conversation "server" sebagai kanal diskusi
    c.env.DB.prepare(`INSERT INTO conversations (id, type, name, owner_id, server_id) VALUES (?1, 'server', ?2, ?3, ?4)`).bind(`srv-${id}`, clean, me, id),
    c.env.DB.prepare(`INSERT INTO conversation_participants (conversation_id, user_id) VALUES (?1, ?2)`).bind(`srv-${id}`, me),
  ])
  return c.json({ serverId: id })
})

serversRoutes.get('/:id/channels', async (c) => {
  const me = c.get('userId')
  const serverId = c.req.param('id')
  const member = await c.env.DB.prepare(`SELECT 1 FROM server_members WHERE server_id = ?1 AND user_id = ?2`)
    .bind(serverId, me)
    .first()
  if (!member) return c.json({ error: 'Bukan anggota server' }, 403)

  const { results } = await c.env.DB.prepare(`SELECT * FROM channels WHERE server_id = ?1 ORDER BY position ASC`)
    .bind(serverId)
    .all<ChannelRow>()
  return c.json({ channels: results ?? [] })
})

serversRoutes.post('/:id/channels', async (c) => {
  const me = c.get('userId')
  const serverId = c.req.param('id')
  const { name, type } = await c.req.json<{ name: string; type: 'text' | 'voice' }>()
  if (!name?.trim() || !['text', 'voice'].includes(type)) return c.json({ error: 'Data tidak valid' }, 400)

  const owner = await c.env.DB.prepare(`SELECT 1 FROM servers WHERE id = ?1 AND owner_id = ?2`).bind(serverId, me).first()
  if (!owner) return c.json({ error: 'Hanya pemilik server' }, 403)

  const id = uuid()
  await c.env.DB.prepare(`INSERT INTO channels (id, server_id, name, type, position) VALUES (?1, ?2, ?3, ?4, 99)`)
    .bind(id, serverId, sanitizeText(name.trim(), 40), type)
    .run()
  return c.json({ channelId: id })
})

serversRoutes.post('/:id/join', async (c) => {
  const me = c.get('userId')
  const serverId = c.req.param('id')
  const exists = await c.env.DB.prepare(`SELECT 1 FROM servers WHERE id = ?1`).bind(serverId).first()
  if (!exists) return c.json({ error: 'Server tidak ditemukan' }, 404)

  await c.env.DB.prepare(`INSERT OR IGNORE INTO server_members (server_id, user_id) VALUES (?1, ?2)`).bind(serverId, me).run()
  // Tambahkan juga ke conversation "server"
  await c.env.DB.prepare(`INSERT OR IGNORE INTO conversation_participants (conversation_id, user_id) VALUES (?1, ?2)`)
    .bind(`srv-${serverId}`, me)
    .run()
  return c.json({ ok: true })
})

serversRoutes.post('/:id/invite', async (c) => {
  const me = c.get('userId')
  const serverId = c.req.param('id')
  const { user_id } = await c.req.json<{ user_id: string }>()

  const member = await c.env.DB.prepare(`SELECT 1 FROM server_members WHERE server_id = ?1 AND user_id = ?2`)
    .bind(serverId, me)
    .first()
  if (!member) return c.json({ error: 'Bukan anggota server' }, 403)

  await c.env.DB.prepare(`INSERT OR IGNORE INTO server_members (server_id, user_id) VALUES (?1, ?2)`).bind(serverId, user_id).run()
  await c.env.DB.prepare(`INSERT OR IGNORE INTO conversation_participants (conversation_id, user_id) VALUES (?1, ?2)`)
    .bind(`srv-${serverId}`, user_id)
    .run()
  return c.json({ ok: true })
})

serversRoutes.delete('/:id', async (c) => {
  const me = c.get('userId')
  const serverId = c.req.param('id')
  const owner = await c.env.DB.prepare(`SELECT 1 FROM servers WHERE id = ?1 AND owner_id = ?2`).bind(serverId, me).first()
  if (!owner) return c.json({ error: 'Hanya pemilik server' }, 403)

  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM channels WHERE server_id = ?1`).bind(serverId),
    c.env.DB.prepare(`DELETE FROM server_members WHERE server_id = ?1`).bind(serverId),
    c.env.DB.prepare(`DELETE FROM conversations WHERE server_id = ?1`).bind(serverId),
    c.env.DB.prepare(`DELETE FROM servers WHERE id = ?1`).bind(serverId),
  ])
  return c.json({ ok: true })
})

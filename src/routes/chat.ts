import { Hono } from 'hono'
import type { Env, MessageRow, SerializedMessage } from '../types'
import { getUser, publicUser } from './users'
import { uuid, sanitizeText } from '../utils/validation'

export async function isParticipant(env: Env, conversationId: string, userId: string): Promise<boolean> {
  const row = await env.DB.prepare(
    `SELECT 1 FROM conversation_participants WHERE conversation_id = ?1 AND user_id = ?2`
  )
    .bind(conversationId, userId)
    .first()
  return !!row
}

export async function getDMConversation(env: Env, a: string, b: string): Promise<string | null> {
  const row = await env.DB.prepare(
    `SELECT c.id FROM conversations c
     JOIN conversation_participants p1 ON p1.conversation_id = c.id AND p1.user_id = ?1
     JOIN conversation_participants p2 ON p2.conversation_id = c.id AND p2.user_id = ?2
     WHERE c.type = 'dm' LIMIT 1`
  )
    .bind(a, b)
    .first<{ id: string }>()
  return row?.id ?? null
}

export async function createGroup(
  env: Env,
  ownerId: string,
  name: string,
  memberIds: string[]
): Promise<string> {
  const id = uuid()
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO conversations (id, type, name, owner_id) VALUES (?1, 'group', ?2, ?3)`).bind(id, name, ownerId),
    env.DB.prepare(`INSERT INTO conversation_participants (conversation_id, user_id) VALUES (?1, ?2)`).bind(id, ownerId),
    ...memberIds
      .filter((m) => m !== ownerId)
      .map((m) => env.DB.prepare(`INSERT INTO conversation_participants (conversation_id, user_id) VALUES (?1, ?2)`).bind(id, m)),
  ])
  return id
}

export async function serializeMessage(env: Env, m: MessageRow): Promise<SerializedMessage> {
  const sender = await getUser(env, m.sender_id)
  let replyPreview: string | null = null
  if (m.reply_to_id) {
    const parent = await env.DB.prepare(`SELECT content, type FROM messages WHERE id = ?1`)
      .bind(m.reply_to_id)
      .first<{ content: string; type: string }>()
    if (parent) replyPreview = parent.type === 'text' ? parent.content.slice(0, 120) : `[${parent.type}]`
  }

  const file = m.file_id
    ? await env.DB.prepare(`SELECT id, name, mime_type, size FROM files WHERE id = ?1`)
        .bind(m.file_id)
        .first<{ id: string; name: string; mime_type: string; size: number }>()
    : null

  const { results: reactions } = await env.DB.prepare(
    `SELECT emoji, user_id FROM message_reactions WHERE message_id = ?1`
  )
    .bind(m.id)
    .all<{ emoji: string; user_id: string }>()

  const grouped = new Map<string, string[]>()
  for (const r of reactions ?? []) {
    const arr = grouped.get(r.emoji) ?? []
    arr.push(r.user_id)
    grouped.set(r.emoji, arr)
  }

  return {
    id: m.id,
    conversationId: m.conversation_id,
    senderId: m.sender_id,
    senderName: sender?.display_name ?? 'Unknown',
    senderAvatar: sender?.avatar_url ?? null,
    replyToId: m.reply_to_id,
    replyPreview,
    type: m.type,
    content: m.deleted_at ? '' : m.content,
    file: file ? { id: file.id, name: file.name, mimeType: file.mime_type, size: file.size } : null,
    editedAt: m.edited_at,
    deletedAt: m.deleted_at,
    createdAt: m.created_at,
    reactions: [...grouped.entries()].map(([emoji, users]) => ({ emoji, users })),
  }
}

export const chatRoutes = new Hono<{ Bindings: Env; Variables: { userId: string } }>()

// Daftar semua conversation milik user (dengan pesan terakhir + unread count)
chatRoutes.get('/conversations', async (c) => {
  const me = c.get('userId')
  const { results: convs } = await c.env.DB.prepare(
    `SELECT c.*, p.last_read_at FROM conversations c
     JOIN conversation_participants p ON p.conversation_id = c.id AND p.user_id = ?1
     ORDER BY c.created_at DESC`
  )
    .bind(me)
    .all()

  type ConvOut = typeof convs extends (infer T)[] ? T[] : never[]
  const out: ConvOut = []

  for (const conv of convs ?? []) {
    const lastMsg = await c.env.DB.prepare(
      `SELECT * FROM messages WHERE conversation_id = ?1 AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1`
    )
      .bind(conv.id as string)
      .first<MessageRow>()

    const unread = await c.env.DB.prepare(
      `SELECT COUNT(*) AS n FROM messages WHERE conversation_id = ?1 AND sender_id != ?2 AND created_at > ?3`
    )
      .bind(conv.id as string, me, (conv as { last_read_at: number }).last_read_at ?? 0)
      .first<{ n: number }>()

    const parts = await c.env.DB.prepare(
      `SELECT u.id, u.unique_id, u.display_name, u.avatar_url, u.bio, u.status
       FROM conversation_participants cp JOIN users u ON u.id = cp.user_id
       WHERE cp.conversation_id = ?1`
    )
      .bind(conv.id as string)
      .all()

    let title: string | null = (conv as { name: string | null }).name
    let icon: string | null = (conv as { icon_url: string | null }).icon_url
    if ((conv as { type: string }).type === 'dm') {
      const other = (parts.results ?? []).find((p) => p.id !== me) as { display_name: string; avatar_url: string | null } | undefined
      title = other ? other.display_name : title
      icon = other ? other.avatar_url : icon
    }

    out.push({
      ...(conv as Record<string, unknown>),
      title,
      icon,
      participants: parts.results ?? [],
      lastMessage: lastMsg ? await serializeMessage(c.env, lastMsg) : null,
      unreadCount: unread?.n ?? 0,
    } as never)
  }

  return c.json({ conversations: out })
})

chatRoutes.post('/conversations/dm', async (c) => {
  const { user_id } = await c.req.json<{ user_id: string }>()
  const me = c.get('userId')
  if (!user_id || user_id === me) return c.json({ error: 'Tidak valid' }, 400)

  const existing = await getDMConversation(c.env, me, user_id)
  if (existing) return c.json({ conversationId: existing })

  const id = uuid()
  await c.env.DB.batch([
    c.env.DB.prepare(`INSERT INTO conversations (id, type) VALUES (?1, 'dm')`).bind(id),
    c.env.DB.prepare(`INSERT INTO conversation_participants (conversation_id, user_id) VALUES (?1, ?2)`).bind(id, me),
    c.env.DB.prepare(`INSERT INTO conversation_participants (conversation_id, user_id) VALUES (?1, ?2)`).bind(id, user_id),
  ])
  return c.json({ conversationId: id })
})

chatRoutes.post('/conversations/group', async (c) => {
  const { name, member_ids } = await c.req.json<{ name: string; member_ids: string[] }>()
  const me = c.get('userId')
  if (!name?.trim()) return c.json({ error: 'Nama grup wajib' }, 400)
  const id = await createGroup(c.env, me, sanitizeText(name.trim(), 80), member_ids ?? [])
  return c.json({ conversationId: id })
})

chatRoutes.get('/conversations/:id/messages', async (c) => {
  const convId = c.req.param('id')
  const me = c.get('userId')
  if (!(await isParticipant(c.env, convId, me))) return c.json({ error: 'Akses ditolak' }, 403)

  const before = Number(c.req.query('before') ?? 0)
  const { results } = await c.env.DB.prepare(
    `SELECT * FROM messages WHERE conversation_id = ?1 AND created_at > ?2 ORDER BY created_at ASC LIMIT 200`
  )
    .bind(convId, before)
    .all<MessageRow>()

  const messages = await Promise.all((results ?? []).map((m) => serializeMessage(c.env, m)))
  return c.json({ messages })
})

chatRoutes.post('/conversations/:id/messages', async (c) => {
  const convId = c.req.param('id')
  const me = c.get('userId')
  if (!(await isParticipant(c.env, convId, me))) return c.json({ error: 'Akses ditolak' }, 403)

  const body = await c.req.json<{
    type?: 'text' | 'image' | 'video' | 'file' | 'voice' | 'call'
    content?: string
    reply_to_id?: string | null
    file_id?: string | null
  }>()

  const type = body.type ?? 'text'
  const content = sanitizeText(body.content ?? '', type === 'text' ? 4000 : 2000)
  if (type === 'text' && !content.trim()) return c.json({ error: 'Pesan kosong' }, 400)

  const id = uuid()
  await c.env.DB.prepare(
    `INSERT INTO messages (id, conversation_id, sender_id, reply_to_id, type, content, file_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
  )
    .bind(id, convId, me, body.reply_to_id ?? null, type, content, body.file_id ?? null)
    .run()

  const row = await c.env.DB.prepare(`SELECT * FROM messages WHERE id = ?1`).bind(id).first<MessageRow>()
  const serialized = row ? await serializeMessage(c.env, row) : null

  // Broadcast ke Durable Object room
  const stub = c.env.CHAT_ROOM.get(c.env.CHAT_ROOM.idFromName(convId))
  await stub.fetch('https://do/broadcast', {
    method: 'POST',
    body: JSON.stringify({ type: 'message', message: serialized }),
  })

  return c.json({ message: serialized })
})

chatRoutes.patch('/messages/:id', async (c) => {
  const me = c.get('userId')
  const id = c.req.param('id')
  const { content } = await c.req.json<{ content: string }>()
  const clean = sanitizeText(content ?? '', 4000)
  if (!clean.trim()) return c.json({ error: 'Pesan kosong' }, 400)

  const msg = await c.env.DB.prepare(`SELECT * FROM messages WHERE id = ?1`).bind(id).first<MessageRow>()
  if (!msg || msg.sender_id !== me) return c.json({ error: 'Tidak diizinkan' }, 403)

  await c.env.DB.prepare(`UPDATE messages SET content = ?2, edited_at = ?3 WHERE id = ?1`)
    .bind(id, clean, Math.floor(Date.now() / 1000))
    .run()

  const updated = await c.env.DB.prepare(`SELECT * FROM messages WHERE id = ?1`).bind(id).first<MessageRow>()
  const serialized = updated ? await serializeMessage(c.env, updated) : null

  const stub = c.env.CHAT_ROOM.get(c.env.CHAT_ROOM.idFromName(msg.conversation_id))
  await stub.fetch('https://do/broadcast', {
    method: 'POST',
    body: JSON.stringify({ type: 'message_updated', message: serialized }),
  })
  return c.json({ message: serialized })
})

chatRoutes.delete('/messages/:id', async (c) => {
  const me = c.get('userId')
  const id = c.req.param('id')
  const msg = await c.env.DB.prepare(`SELECT * FROM messages WHERE id = ?1`).bind(id).first<MessageRow>()
  if (!msg || msg.sender_id !== me) return c.json({ error: 'Tidak diizinkan' }, 403)

  await c.env.DB.prepare(`UPDATE messages SET deleted_at = ?2 WHERE id = ?1`)
    .bind(id, Math.floor(Date.now() / 1000))
    .run()

  const stub = c.env.CHAT_ROOM.get(c.env.CHAT_ROOM.idFromName(msg.conversation_id))
  await stub.fetch('https://do/broadcast', {
    method: 'POST',
    body: JSON.stringify({ type: 'message_deleted', conversationId: msg.conversation_id, messageId: id }),
  })
  return c.json({ ok: true })
})

chatRoutes.post('/messages/:id/react', async (c) => {
  const me = c.get('userId')
  const id = c.req.param('id')
  const { emoji } = await c.req.json<{ emoji: string }>()
  if (!emoji || emoji.length > 8) return c.json({ error: 'Emoji tidak valid' }, 400)

  const msg = await c.env.DB.prepare(`SELECT conversation_id FROM messages WHERE id = ?1`)
    .bind(id)
    .first<{ conversation_id: string }>()
  if (!msg) return c.json({ error: 'Tidak ditemukan' }, 404)

  const existing = await c.env.DB.prepare(
    `SELECT 1 FROM message_reactions WHERE message_id = ?1 AND user_id = ?2 AND emoji = ?3`
  )
    .bind(id, me, emoji)
    .first()

  if (existing) {
    await c.env.DB.prepare(`DELETE FROM message_reactions WHERE message_id = ?1 AND user_id = ?2 AND emoji = ?3`)
      .bind(id, me, emoji)
      .run()
  } else {
    await c.env.DB.prepare(`INSERT INTO message_reactions (message_id, user_id, emoji) VALUES (?1, ?2, ?3)`)
      .bind(id, me, emoji)
      .run()
  }

  const { results: reactions } = await c.env.DB.prepare(`SELECT emoji FROM message_reactions WHERE message_id = ?1`)
    .bind(id)
    .all<{ emoji: string }>()
  const emojis = [...new Set((reactions ?? []).map((r) => r.emoji))]

  const stub = c.env.CHAT_ROOM.get(c.env.CHAT_ROOM.idFromName(msg.conversation_id))
  await stub.fetch('https://do/broadcast', {
    method: 'POST',
    body: JSON.stringify({ type: 'reaction', conversationId: msg.conversation_id, messageId: id, emojis }),
  })
  return c.json({ emojis })
})

chatRoutes.post('/conversations/:id/read', async (c) => {
  const convId = c.req.param('id')
  const me = c.get('userId')
  await c.env.DB.prepare(`UPDATE conversation_participants SET last_read_at = ?2 WHERE conversation_id = ?1 AND user_id = ?3`)
    .bind(convId, Math.floor(Date.now() / 1000), me)
    .run()
  return c.json({ ok: true })
})

// Endpoint status kehadiran (dipakai saat login/ubah status manual)
chatRoutes.post('/presence', async (c) => {
  const me = c.get('userId')
  const { status } = await c.req.json<{ status: string }>()
  if (!['online', 'idle', 'dnd', 'offline'].includes(status)) return c.json({ error: 'Status tidak valid' }, 400)

  await c.env.DB.prepare(`UPDATE users SET status = ?2, last_seen_at = ?3 WHERE id = ?1`)
    .bind(me, status, Math.floor(Date.now() / 1000))
    .run()

  const stub = c.env.PRESENCE.get(c.env.PRESENCE.idFromName('global'))
  await stub.fetch('https://do/presence', {
    method: 'POST',
    body: JSON.stringify({ userId: me, status }),
  })
  const u = await getUser(c.env, me)
  return c.json({ user: u ? publicUser(u) : null })
})

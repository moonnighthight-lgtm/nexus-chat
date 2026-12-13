import { Hono } from 'hono'
import type { Env } from '../types'
import { assertFileSize, isAllowedMime, r2KeyFor, uuid } from '../utils/validation'
import { getFileRow, putFile } from '../utils/r2'

export const filesRoutes = new Hono<{ Bindings: Env; Variables: { userId: string } }>()

filesRoutes.post('/', async (c) => {
  const me = c.get('userId')
  const form = await c.req.formData()
  const file = form.get('file') as File | null

  if (!file) return c.json({ error: 'File wajib diisi' }, 400)
  if (!isAllowedMime(file.type)) return c.json({ error: 'Tipe file tidak diizinkan' }, 415)

  try {
    assertFileSize(file.size)
  } catch (e) {
    return c.json({ error: (e as Error).message }, 413)
  }

  const id = uuid()
  const key = r2KeyFor(me, file.name)
  const buf = await file.arrayBuffer()

  await putFile(c.env, key, buf, file.type)
  await c.env.DB.prepare(`INSERT INTO files (id, r2_key, owner_id, name, mime_type, size) VALUES (?1, ?2, ?3, ?4, ?5, ?6)`)
    .bind(id, key, me, file.name.slice(0, 200), file.type, file.size)
    .run()

  return c.json({
    file: { id, name: file.name, mimeType: file.type, size: file.size, url: `/api/files/${id}` },
  })
})

// Akses file — hanya participant yang memakai file tsb atau owner
filesRoutes.get('/:id', async (c) => {
  const me = c.get('userId')
  const row = await getFileRow(c.env, c.req.param('id'))
  if (!row) return c.json({ error: 'File tidak ditemukan' }, 404)

  if (row.owner_id !== me) {
    const used = await c.env.DB.prepare(`SELECT 1 FROM messages WHERE file_id = ?1 LIMIT 1`).bind(row.id).first()
    if (!used) return c.json({ error: 'Akses ditolak' }, 403)
  }

  const object = await c.env.FILES.get(row.r2_key)
  if (!object) return c.json({ error: 'File tidak ditemukan' }, 404)

  const headers = new Headers({
    'Content-Type': row.mime_type,
    'Content-Length': String(row.size),
    'Content-Disposition': `inline; filename="${encodeURIComponent(row.name)}"`,
    'Cache-Control': 'private, max-age=31536000, immutable',
  })

  if (object.body) {
    return new Response(object.body, { headers })
  }
  return new Response(null, { status: 404, headers })
})

filesRoutes.delete('/:id', async (c) => {
  const me = c.get('userId')
  const row = await getFileRow(c.env, c.req.param('id'))
  if (!row || row.owner_id !== me) return c.json({ error: 'Tidak diizinkan' }, 403)

  await c.env.FILES.delete(row.r2_key)
  await c.env.DB.prepare(`DELETE FROM files WHERE id = ?1`).bind(row.id).run()
  return c.json({ ok: true })
})

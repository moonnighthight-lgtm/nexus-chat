import { Hono } from 'hono'
import type { Env, FileRow } from '../types'
import { isAllowedMime, uuid } from '../utils/validation'

const MAX_BYTES = 2 * 1024 * 1024 // 2MB — disimpan di D1 sebagai Base64

export const filesRoutes = new Hono<{ Bindings: Env; Variables: { userId: string } }>()

async function getFileRow(env: Env, id: string): Promise<FileRow | null> {
  return (await env.DB.prepare('SELECT * FROM files WHERE id = ?1').bind(id).first<FileRow>()) ?? null
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  const chunk = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function dataUrlToBytes(dataUrl: string): { mime: string; body: Uint8Array } | null {
  const m = /^data:([^;]+);base64,(.+)$/s.exec(dataUrl)
  if (!m) return null
  const mime = m[1]
  const b64 = m[2]
  try {
    const binary = atob(b64)
    const body = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) body[i] = binary.charCodeAt(i)
    return { mime, body }
  } catch {
    return null
  }
}

/** Upload foto / dokumen / voice note → D1 (Base64 Data URL), tanpa R2 */
filesRoutes.post('/', async (c) => {
  try {
    const me = c.get('userId')
    const form = await c.req.formData()
    const file = form.get('file') as File | null

    if (!file) return c.json({ error: 'File wajib diisi' }, 400)

    const mime = file.type || 'application/octet-stream'
    if (!isAllowedMime(mime)) {
      return c.json({ error: 'Tipe file tidak diizinkan' }, 415)
    }

    if (!Number.isFinite(file.size) || file.size <= 0) {
      return c.json({ error: 'Ukuran file tidak valid' }, 400)
    }
    if (file.size > MAX_BYTES) {
      return c.json({ error: 'Ukuran file maksimal 2MB (mode tanpa R2)' }, 413)
    }

    const buf = await file.arrayBuffer()
    const b64 = arrayBufferToBase64(buf)
    const dataUrl = `data:${mime};base64,${b64}`

    const id = uuid()
    const safeName = (file.name || 'file').slice(0, 200)

    // Kolom r2_key dipakai menyimpan Data URL (R2 sudah dihapus)
    await c.env.DB.prepare(
      `INSERT INTO files (id, r2_key, owner_id, name, mime_type, size) VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
    )
      .bind(id, dataUrl, me, safeName, mime, file.size)
      .run()

    return c.json({
      file: {
        id,
        name: safeName,
        mimeType: mime,
        size: file.size,
        url: `/api/files/${id}`,
      },
    })
  } catch (err) {
    console.error('files POST error:', err)
    return c.json(
      { error: err instanceof Error ? err.message : 'Gagal mengunggah file' },
      500
    )
  }
})

/** Ambil file — decode Base64 dari D1, stream sebagai binary */
filesRoutes.get('/:id', async (c) => {
  try {
    const me = c.get('userId')
    const row = await getFileRow(c.env, c.req.param('id'))
    if (!row) return c.json({ error: 'File tidak ditemukan' }, 404)

    if (row.owner_id !== me) {
      const used = await c.env.DB.prepare(`SELECT 1 FROM messages WHERE file_id = ?1 LIMIT 1`)
        .bind(row.id)
        .first()
      if (!used) return c.json({ error: 'Akses ditolak' }, 403)
    }

    // Mode D1: r2_key berisi data:...;base64,...
    if (row.r2_key.startsWith('data:')) {
      const parsed = dataUrlToBytes(row.r2_key)
      if (!parsed) return c.json({ error: 'Data file rusak' }, 500)

      return new Response(parsed.body, {
        headers: {
          'Content-Type': row.mime_type || parsed.mime,
          'Content-Length': String(parsed.body.byteLength),
          'Content-Disposition': `inline; filename="${encodeURIComponent(row.name)}"`,
          'Cache-Control': 'private, max-age=86400',
        },
      })
    }

    return c.json({ error: 'File tidak tersedia (penyimpanan lama tanpa R2)' }, 404)
  } catch (err) {
    console.error('files GET error:', err)
    return c.json({ error: 'Gagal mengambil file' }, 500)
  }
})

filesRoutes.delete('/:id', async (c) => {
  try {
    const me = c.get('userId')
    const row = await getFileRow(c.env, c.req.param('id'))
    if (!row || row.owner_id !== me) return c.json({ error: 'Tidak diizinkan' }, 403)

    await c.env.DB.prepare(`DELETE FROM files WHERE id = ?1`).bind(row.id).run()
    return c.json({ ok: true })
  } catch (err) {
    console.error('files DELETE error:', err)
    return c.json({ error: 'Gagal menghapus file' }, 500)
  }
})

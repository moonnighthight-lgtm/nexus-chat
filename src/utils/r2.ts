import type { Env, FileRow } from '../types'

export async function putFile(env: Env, key: string, body: ArrayBuffer, contentType: string): Promise<void> {
  await env.FILES.put(key, body, {
    httpMetadata: { contentType },
  })
}

export async function getFileRow(env: Env, id: string): Promise<FileRow | null> {
  return (await env.DB.prepare('SELECT * FROM files WHERE id = ?1').bind(id).first<FileRow>()) ?? null
}

export async function deleteFile(env: Env, file: FileRow): Promise<void> {
  await env.FILES.delete(file.r2_key)
  await env.DB.prepare('DELETE FROM files WHERE id = ?1').bind(file.id).run()
}

/** URL publik file melalui route terproteksi /api/files/:id */
export function fileUrl(baseUrl: string, id: string): string {
  return `${baseUrl}/api/files/${id}`
}

'use client'

/**
 * Upload un fichier vers Cloudflare R2 via l'API route /api/upload.
 * À utiliser côté client (composants React).
 *
 * Remplace : supabase.storage.from('store-assets').upload(path, file)
 */
export async function uploadFileClient(
  path: string,
  file: File,
): Promise<string> {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('path', path)

  const res = await fetch('/api/upload', {
    method: 'POST',
    body: formData,
  })

  const data = await res.json()

  if (!res.ok || data.error) {
    throw new Error(data.error ?? 'Erreur upload')
  }

  return data.url as string
}

import { PutObjectCommand } from '@aws-sdk/client-s3'
import { getR2Client, R2_BUCKET, R2_PUBLIC_URL } from './client'

/**
 * Upload un fichier vers Cloudflare R2.
 * Retourne l'URL publique du fichier.
 *
 * @param path   Chemin dans le bucket, ex: "store-id/products/uuid.jpg"
 * @param body   Buffer ou Blob du fichier
 * @param contentType  MIME type, ex: "image/jpeg"
 */
export async function uploadToR2(
  path: string,
  body: Buffer | Uint8Array | Blob | ReadableStream,
  contentType: string,
): Promise<string> {
  const client = getR2Client()

  await client.send(
    new PutObjectCommand({
      Bucket:      R2_BUCKET,
      Key:         path,
      Body:        body as any,
      ContentType: contentType,
      CacheControl: 'public, max-age=31536000, immutable',
    }),
  )

  return `${R2_PUBLIC_URL}/${path}`
}

/**
 * Upload depuis un File/Blob côté serveur (API route).
 * Lit le fichier en mémoire puis l'envoie à R2.
 */
export async function uploadFileToR2(
  path: string,
  file: File | Blob,
): Promise<string> {
  const arrayBuffer = await file.arrayBuffer()
  const buffer      = Buffer.from(arrayBuffer)
  const contentType = file.type || 'application/octet-stream'
  return uploadToR2(path, buffer, contentType)
}

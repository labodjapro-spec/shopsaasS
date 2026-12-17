import { S3Client } from '@aws-sdk/client-s3'

/**
 * Client S3 compatible Cloudflare R2.
 * Utilisé côté serveur uniquement (API routes, Server Actions).
 */
export function getR2Client() {
  return new S3Client({
    region: 'auto',
    endpoint: process.env.R2_ENDPOINT!,
    credentials: {
      accessKeyId:     process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  })
}

export const R2_BUCKET      = process.env.R2_BUCKET ?? 'store-assets'
export const R2_PUBLIC_URL  = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? '').replace(/\/$/, '')

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { uploadFileToR2 } from '@/lib/r2/upload'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST /api/upload
 * Body : FormData avec les champs :
 *   - file   : File
 *   - path   : string  (ex: "store-id/products/uuid.jpg")
 *
 * Retourne : { url: string }
 *
 * Cette route est appelée depuis le client (navigateur) pour uploader
 * vers Cloudflare R2 via le serveur Next.js (les clés R2 restent privées).
 */
export async function POST(req: NextRequest) {
  try {
    // Vérifier que l'utilisateur est connecté
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
    }

    const formData = await req.formData()
    const file = formData.get('file') as File | null
    const path = formData.get('path') as string | null

    if (!file || !path) {
      return NextResponse.json({ error: 'file et path sont requis' }, { status: 400 })
    }

    // Limite 50 Mo
    if (file.size > 50 * 1024 * 1024) {
      return NextResponse.json({ error: 'Fichier trop volumineux (max 50 Mo)' }, { status: 400 })
    }

    const url = await uploadFileToR2(path, file)

    return NextResponse.json({ url })
  } catch (err: any) {
    console.error('[upload] Erreur R2:', err?.message)
    return NextResponse.json({ error: 'Erreur upload: ' + err?.message }, { status: 500 })
  }
}

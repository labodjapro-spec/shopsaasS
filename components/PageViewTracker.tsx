'use client'

import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'

/**
 * Composant client léger à placer dans le layout de la boutique publique.
 * Enregistre une visite dans page_views dès que la page est chargée.
 * Aucun cookie, aucune donnée personnelle.
 */
export function PageViewTracker({ storeId, page }: { storeId: string; page: string }) {
  useEffect(() => {
    const supabase = createClient()
    const referrer = document.referrer ? new URL(document.referrer).hostname : null
    supabase.from('page_views').insert({ store_id: storeId, page, referrer }).then(() => {})
  }, [storeId, page])

  return null
}

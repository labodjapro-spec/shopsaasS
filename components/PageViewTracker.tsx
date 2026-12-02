'use client'

import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'

/**
 * Détecte la source de trafic depuis les UTM params et le referrer.
 * Priorité : utm_source > referrer domain > 'direct'
 */
function detectSource(params: URLSearchParams, referrerHostname: string | null): string {
  // 1. UTM source explicite — le plus fiable (mis par la plateforme pub)
  const utm = params.get('utm_source')?.toLowerCase() ?? ''

  if (utm) {
    if (/facebook|fb|instagram|ig|meta/.test(utm)) return 'facebook'
    if (/tiktok|ttclid/.test(utm)) return 'tiktok'
    if (/google|gclid|cpc/.test(utm)) return 'google'
    if (/whatsapp|wa/.test(utm)) return 'whatsapp'
    if (/youtube/.test(utm)) return 'youtube'
    if (/twitter|x\.com/.test(utm)) return 'twitter'
    if (/snapchat/.test(utm)) return 'snapchat'
    if (/email|newsletter/.test(utm)) return 'email'
    return utm // garder la valeur brute si inconnue
  }

  // 2. Paramètres spéciaux des plateformes (sans UTM)
  if (params.has('fbclid')) return 'facebook'
  if (params.has('ttclid')) return 'tiktok'
  if (params.has('gclid'))  return 'google'

  // 3. Referrer domain
  if (referrerHostname) {
    if (/facebook\.com|fb\.com|instagram\.com|l\.facebook\.com/.test(referrerHostname)) return 'facebook'
    if (/tiktok\.com/.test(referrerHostname)) return 'tiktok'
    if (/google\.|googleadservices\.com/.test(referrerHostname)) return 'google'
    if (/whatsapp\.com/.test(referrerHostname)) return 'whatsapp'
    if (/youtube\.com|youtu\.be/.test(referrerHostname)) return 'youtube'
    if (/twitter\.com|t\.co|x\.com/.test(referrerHostname)) return 'twitter'
    if (/snapchat\.com/.test(referrerHostname)) return 'snapchat'
    if (/wa\.me/.test(referrerHostname)) return 'whatsapp'
    return 'other' // vient d'un autre site
  }

  // 4. Pas de referrer = accès direct (lien copié, barre d'adresse, SMS)
  return 'direct'
}

/**
 * Composant client léger à placer dans le layout de la boutique publique.
 * Enregistre une visite dans page_views avec la source de trafic détectée.
 * Aucun cookie, aucune donnée personnelle.
 */
export function PageViewTracker({ storeId, page }: { storeId: string; page: string }) {
  useEffect(() => {
    const supabase = createClient()

    const params   = new URLSearchParams(window.location.search)
    const referrer = document.referrer
    let referrerHostname: string | null = null
    try { referrerHostname = referrer ? new URL(referrer).hostname : null } catch { /* ignore */ }

    const source      = detectSource(params, referrerHostname)
    const utm_source   = params.get('utm_source')   ?? null
    const utm_medium   = params.get('utm_medium')   ?? null
    const utm_campaign = params.get('utm_campaign') ?? null

    supabase.from('page_views').insert({
      store_id:    storeId,
      page,
      referrer:    referrerHostname,
      source,
      utm_source,
      utm_medium,
      utm_campaign,
    }).then(() => {})
  }, [storeId, page])

  return null
}

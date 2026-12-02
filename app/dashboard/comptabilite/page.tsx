import { requirePerm } from '@/lib/context'
import { getDateBounds } from '@/lib/date-range'
import { formatMoney } from '@/lib/utils'
import { PageHeader } from '@/components/ui'
import { DateRange } from '@/app/dashboard/DateRange'
import ComptaCharts from './ComptaCharts'
import ComptaProductFilter from './ComptaProductFilter'
import Link from 'next/link'

const SOURCE_CONFIG: Record<string, { label: string; emoji: string; bg: string; bar: string }> = {
  facebook:  { label: 'Facebook / Instagram', emoji: '📘', bg: 'bg-blue-50',    bar: 'bg-blue-500' },
  tiktok:    { label: 'TikTok',               emoji: '🎵', bg: 'bg-zinc-900/5', bar: 'bg-zinc-800' },
  google:    { label: 'Google',               emoji: '🔍', bg: 'bg-red-50',     bar: 'bg-red-500'  },
  whatsapp:  { label: 'WhatsApp',             emoji: '💬', bg: 'bg-green-50',   bar: 'bg-green-500'},
  youtube:   { label: 'YouTube',              emoji: '▶️',  bg: 'bg-red-50',     bar: 'bg-red-600'  },
  twitter:   { label: 'Twitter / X',          emoji: '𝕏',  bg: 'bg-zinc-50',    bar: 'bg-zinc-700' },
  snapchat:  { label: 'Snapchat',             emoji: '👻', bg: 'bg-yellow-50',  bar: 'bg-yellow-400'},
  email:     { label: 'Email / Newsletter',   emoji: '📧', bg: 'bg-violet-50',  bar: 'bg-violet-500'},
  direct:    { label: 'Direct / SMS / Copié', emoji: '🔗', bg: 'bg-zinc-50',    bar: 'bg-zinc-400' },
  other:     { label: 'Autre site',           emoji: '🌐', bg: 'bg-zinc-50',    bar: 'bg-zinc-300' },
}

const STATUS_COLORS: Record<string, string> = {
  new:         '#8b5cf6',
  confirmed:   '#10b981',
  unreachable: '#f97316',
  scheduled:   '#3b82f6',
  shipped:     '#f59e0b',
  delivered:   '#22c55e',
  cancelled:   '#ef4444',
  returned:    '#6b7280',
}

const STATUS_LABELS: Record<string, string> = {
  new:         'Nouvelles',
  confirmed:   'Confirmées',
  unreachable: 'Injoignables',
  scheduled:   'Programmées',
  shipped:     'Expédiées',
  delivered:   'Livrées',
  cancelled:   'Annulées',
  returned:    'Retournées',
}

const STATUS_TINTS: Record<string, { tint: string; text: string; dot: string }> = {
  new:         { tint: 'bg-violet-50',  text: 'text-violet-800',  dot: 'bg-violet-500' },
  confirmed:   { tint: 'bg-emerald-50', text: 'text-emerald-800', dot: 'bg-emerald-500' },
  unreachable: { tint: 'bg-orange-50',  text: 'text-orange-800',  dot: 'bg-orange-500' },
  scheduled:   { tint: 'bg-blue-50',    text: 'text-blue-800',    dot: 'bg-blue-500' },
  shipped:     { tint: 'bg-amber-50',   text: 'text-amber-800',   dot: 'bg-amber-500' },
  delivered:   { tint: 'bg-green-50',   text: 'text-green-800',   dot: 'bg-green-600' },
  cancelled:   { tint: 'bg-red-50',     text: 'text-red-800',     dot: 'bg-red-500' },
  returned:    { tint: 'bg-zinc-100',   text: 'text-zinc-800',    dot: 'bg-zinc-500' },
}

export default async function ComptabilitePage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string; product?: string }>
}) {
  const { range = '30d', from, to, product: selectedProductId } = await searchParams
  const { supabase, store } = await requirePerm('analytics.read')

  const { start, end } = getDateBounds(range, from, to)

  // ── Charger tous les produits actifs pour le filtre ──
  const { data: productsList } = await supabase
    .from('products')
    .select('id, title, images')
    .eq('store_id', store.id)
    .eq('status', 'active')
    .order('title')

  const products = (productsList ?? []) as { id: string; title: string; images: string[] }[]

  // ── Sources de trafic ──
  const { data: pageViewsData } = await supabase
    .from('page_views')
    .select('source, utm_campaign')
    .eq('store_id', store.id)
    .gte('created_at', start.toISOString())
    .lte('created_at', end.toISOString())

  const pageViews = (pageViewsData ?? []) as { source: string; utm_campaign: string | null }[]
  const totalVisits = pageViews.length

  // Grouper par source
  const sourceMap = new Map<string, number>()
  for (const v of pageViews) {
    const s = v.source ?? 'direct'
    sourceMap.set(s, (sourceMap.get(s) ?? 0) + 1)
  }
  const sourceStats = Array.from(sourceMap.entries())
    .map(([source, count]) => ({ source, count, pct: totalVisits > 0 ? Math.round((count / totalVisits) * 100) : 0 }))
    .sort((a, b) => b.count - a.count)

  // Grouper par campagne UTM (top 5)
  const campaignMap = new Map<string, number>()
  for (const v of pageViews) {
    if (v.utm_campaign) campaignMap.set(v.utm_campaign, (campaignMap.get(v.utm_campaign) ?? 0) + 1)
  }
  const campaignStats = Array.from(campaignMap.entries())
    .map(([name, count]) => ({ name, count, pct: totalVisits > 0 ? Math.round((count / totalVisits) * 100) : 0 }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)

  // ── Charger toutes les variantes pour résoudre variant_id → product title ──
  const { data: variantsList } = await supabase
    .from('variants')
    .select('id, product_id, products(id, title)')
    .eq('store_id', store.id)

  // Map variant_id → product title
  const variantToProduct = new Map<string, { id: string; title: string }>()
  for (const v of (variantsList ?? []) as any[]) {
    if (v.products) {
      variantToProduct.set(v.id, { id: v.products.id, title: v.products.title })
    }
  }

  // ── Charger toutes les commandes de la période ──
  const { data: orders } = await supabase
    .from('orders')
    .select('id, total, status, created_at, lines, markets(currency)')
    .eq('store_id', store.id)
    .gte('created_at', start.toISOString())
    .lte('created_at', end.toISOString())
    .order('created_at', { ascending: true })

  const allOrdersRaw = (orders ?? []) as any[]
  const currency = allOrdersRaw[0]?.markets?.currency ?? 'XOF'

  // ── Résoudre les noms de produits dans les lignes ──
  // On enrichit chaque commande avec product_id résolu par ligne
  function resolveLineName(line: any): string {
    // 1. title direct
    if (line.title && line.title !== 'Produit') return line.title
    // 2. via variant_id
    if (line.variant_id && variantToProduct.has(line.variant_id)) {
      return variantToProduct.get(line.variant_id)!.title
    }
    // 3. product_title
    if (line.product_title) return line.product_title
    // 4. fallback
    return line.title || 'Produit'
  }

  function resolveLineProductId(line: any): string | null {
    if (line.variant_id && variantToProduct.has(line.variant_id)) {
      return variantToProduct.get(line.variant_id)!.id
    }
    return null
  }

  // ── Filtrer par produit si sélectionné ──
  let allOrders = allOrdersRaw
  if (selectedProductId) {
    allOrders = allOrdersRaw.filter(o => {
      if (!Array.isArray(o.lines)) return false
      return o.lines.some((line: any) => {
        const pid = resolveLineProductId(line)
        const name = resolveLineName(line)
        const product = products.find(p => p.id === selectedProductId)
        return pid === selectedProductId || (product && name === product.title)
      })
    })
  }

  // ── Métriques globales ──
  const totalRevenue = allOrders
    .filter(o => ['confirmed', 'scheduled', 'shipped', 'delivered'].includes(o.status))
    .reduce((s: number, o: any) => s + (Number(o.total) || 0), 0)

  const totalOrders = allOrders.length
  const deliveredOrders = allOrders.filter((o: any) => o.status === 'delivered')
  const cancelledOrders = allOrders.filter((o: any) => o.status === 'cancelled')
  const avgOrderValue = totalOrders > 0
    ? allOrders.reduce((s: number, o: any) => s + (Number(o.total) || 0), 0) / totalOrders
    : 0
  const deliveryRate = totalOrders > 0
    ? Math.round((deliveredOrders.length / totalOrders) * 100)
    : 0
  const cancellationRate = totalOrders > 0
    ? Math.round((cancelledOrders.length / totalOrders) * 100)
    : 0

  // ── Stats par statut ──
  const byStatus = Object.keys(STATUS_LABELS).map(key => ({
    key,
    label: STATUS_LABELS[key],
    color: STATUS_COLORS[key],
    count: allOrders.filter((o: any) => o.status === key).length,
    total: allOrders.filter((o: any) => o.status === key).reduce((s: number, o: any) => s + (Number(o.total) || 0), 0),
  })).filter(s => s.count > 0)

  // ── Évolution par jour ──
  const dayMap = new Map<string, { date: string; revenue: number; count: number; delivered: number; cancelled: number }>()
  for (const o of allOrders) {
    const day = o.created_at.slice(0, 10)
    if (!dayMap.has(day)) dayMap.set(day, { date: day, revenue: 0, count: 0, delivered: 0, cancelled: 0 })
    const d = dayMap.get(day)!
    d.count++
    if (['confirmed', 'scheduled', 'shipped', 'delivered'].includes(o.status)) d.revenue += Number(o.total) || 0
    if (o.status === 'delivered') d.delivered++
    if (o.status === 'cancelled') d.cancelled++
  }
  const dailyData = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date))

  // ── Top jours ──
  const topDays = [...dailyData].sort((a, b) => b.revenue - a.revenue).slice(0, 3)

  // ── Ventes par produit (toujours sur toutes les commandes, pas filtrées) ──
  const productSalesMap = new Map<string, { id: string | null; name: string; qty: number; revenue: number; image?: string }>()

  for (const o of allOrdersRaw) {
    if (!Array.isArray(o.lines)) continue
    const isActive = ['confirmed', 'scheduled', 'shipped', 'delivered'].includes(o.status)
    for (const line of o.lines) {
      const name = resolveLineName(line)
      const pid = resolveLineProductId(line)
      const qty = Number(line.quantity) || 1
      const rev = isActive ? (Number(line.price) || 0) * qty : 0
      const key = pid ?? name
      const img = pid ? products.find(p => p.id === pid)?.images?.[0] : undefined
      const existing = productSalesMap.get(key) ?? { id: pid, name, qty: 0, revenue: 0, image: img }
      existing.qty += qty
      existing.revenue += rev
      productSalesMap.set(key, existing)
    }
  }

  const productSales = Array.from(productSalesMap.values())
    .sort((a, b) => b.revenue - a.revenue || b.qty - a.qty)
  const totalProductRevenue = productSales.reduce((s, p) => s + p.revenue, 0)

  const selectedProduct = selectedProductId ? products.find(p => p.id === selectedProductId) : null

  // ── Visites pour le produit sélectionné ──
  let productVisits = 0
  if (selectedProductId) {
    const { count } = await supabase
      .from('page_views')
      .select('id', { count: 'exact', head: true })
      .eq('store_id', store.id)
      .gte('created_at', start.toISOString())
      .lte('created_at', end.toISOString())
    productVisits = count ?? 0
  }

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeader
          title="Comptabilité"
          subtitle={selectedProduct ? `Analyse · ${selectedProduct.title}` : 'Analyse financière de ta boutique'}
        />
        <DateRange align="right" />
      </div>

      {/* ── Filtre produit ── */}
      <ComptaProductFilter
        products={products}
        selectedProductId={selectedProductId ?? null}
        range={range}
        from={from}
        to={to}
      />

      {/* ── Ventes par produit — EN HAUT ── */}
      {productSales.length > 0 && !selectedProductId && (
        <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-zinc-900">Ventes par produit</h2>
              <p className="text-xs text-zinc-400 mt-0.5">CA actif et quantités sur la période · clique pour filtrer</p>
            </div>
          </div>
          <div className="divide-y divide-zinc-50">
            {productSales.map((p, i) => {
              const pct = totalProductRevenue > 0 ? Math.round((p.revenue / totalProductRevenue) * 100) : 0
              const colors = ['bg-violet-500', 'bg-emerald-500', 'bg-amber-500', 'bg-sky-500', 'bg-rose-500']
              const barColor = colors[i % colors.length]
              const href = p.id
                ? `/dashboard/comptabilite?range=${range}${from ? `&from=${from}` : ''}${to ? `&to=${to}` : ''}&product=${p.id}`
                : '#'
              return (
                <Link key={p.id ?? p.name} href={href} className="flex items-center gap-4 px-6 py-4 hover:bg-zinc-50 transition-colors group">
                  <div className={`flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-black text-white ${
                    i === 0 ? 'bg-amber-400' : i === 1 ? 'bg-zinc-400' : i === 2 ? 'bg-orange-400' : 'bg-zinc-200 text-zinc-500'
                  }`}>{i + 1}</div>
                  {p.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.image} alt={p.name} className="size-10 rounded-lg object-cover border border-zinc-100 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-zinc-800 truncate group-hover:text-violet-700">{p.name}</p>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-zinc-100">
                      <div className={`h-1.5 rounded-full ${barColor} transition-all`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    {p.revenue > 0
                      ? <p className="text-sm font-black text-zinc-900">{formatMoney(p.revenue, currency)}</p>
                      : <p className="text-xs text-zinc-400">Pas de vente</p>}
                    <p className="text-[11px] text-zinc-400">{p.qty} vendu{p.qty > 1 ? 's' : ''} · {pct}%</p>
                  </div>
                </Link>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Vue produit sélectionné ── */}
      {selectedProduct && (
        <div className="rounded-2xl border border-violet-200 bg-violet-50 p-5 flex items-center gap-4">
          {selectedProduct.images?.[0] && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={selectedProduct.images[0]} alt={selectedProduct.title} className="size-16 rounded-xl object-cover border border-violet-200 shrink-0" />
          )}
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-violet-500 mb-1">Filtre actif</p>
            <p className="text-lg font-black text-violet-900 truncate">{selectedProduct.title}</p>
            <p className="text-xs text-violet-600 mt-0.5">{totalOrders} commande{totalOrders !== 1 ? 's' : ''} · {productVisits} visite{productVisits !== 1 ? 's' : ''} sur la période</p>
          </div>
          <Link
            href={`/dashboard/comptabilite?range=${range}${from ? `&from=${from}` : ''}${to ? `&to=${to}` : ''}`}
            className="shrink-0 rounded-xl border border-violet-300 bg-white px-4 py-2 text-xs font-bold text-violet-700 hover:bg-violet-100 transition"
          >
            Voir tout →
          </Link>
        </div>
      )}

      {/* ── KPIs principaux ── */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Chiffre d\'affaires actif',
            value: formatMoney(totalRevenue, currency),
            note: 'Confirmées, programmées, expédiées, livrées',
            gradient: 'from-violet-500 to-violet-700',
            text: 'text-violet-700',
            small: true,
          },
          {
            label: 'Commandes reçues',
            value: String(totalOrders),
            note: 'Toutes commandes confondues',
            gradient: 'from-emerald-500 to-emerald-700',
            text: 'text-emerald-700',
            small: false,
          },
          {
            label: 'Panier moyen',
            value: formatMoney(avgOrderValue, currency),
            note: 'Moyenne par commande',
            gradient: 'from-amber-500 to-orange-600',
            text: 'text-amber-700',
            small: true,
          },
          {
            label: 'Taux de livraison',
            value: `${deliveryRate}%`,
            note: `${deliveredOrders.length} livrées · ${cancellationRate}% annulées`,
            gradient: 'from-sky-500 to-blue-600',
            text: 'text-sky-700',
            small: false,
          },
        ].map((kpi, i) => (
          <div key={i} className="relative overflow-hidden rounded-2xl border bg-white p-5 shadow-sm">
            <div className={`absolute -right-4 -top-4 size-20 rounded-full bg-gradient-to-br opacity-10 ${kpi.gradient}`} />
            <p className="text-xs font-bold uppercase tracking-wide text-zinc-400">{kpi.label}</p>
            <p className={`mt-2 font-black tracking-tight ${kpi.text} ${kpi.small ? 'text-2xl' : 'text-4xl'}`}>{kpi.value}</p>
            <p className="mt-1.5 text-xs text-zinc-400">{kpi.note}</p>
          </div>
        ))}
      </div>

      {/* ── Graphes ── */}
      <ComptaCharts dailyData={dailyData} byStatus={byStatus} currency={currency} />

      {/* ── Sources de trafic ── */}
      {totalVisits > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Par source */}
          <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100">
              <h2 className="font-bold text-zinc-900">Sources de trafic</h2>
              <p className="text-xs text-zinc-400 mt-0.5">{totalVisits} visite{totalVisits > 1 ? 's' : ''} sur la période</p>
            </div>
            <div className="divide-y divide-zinc-50">
              {sourceStats.map(s => {
                const cfg = SOURCE_CONFIG[s.source] ?? SOURCE_CONFIG.other
                return (
                  <div key={s.source} className="flex items-center gap-4 px-6 py-3">
                    <div className={`flex size-9 shrink-0 items-center justify-center rounded-xl text-lg ${cfg.bg}`}>
                      {cfg.emoji}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-sm font-semibold text-zinc-800">{cfg.label}</p>
                        <p className="text-sm font-black text-zinc-700">{s.count}</p>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-zinc-100">
                        <div className={`h-1.5 rounded-full ${cfg.bar} transition-all`} style={{ width: `${s.pct}%` }} />
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-bold text-zinc-400 w-10 text-right">{s.pct}%</span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Par campagne UTM */}
          {campaignStats.length > 0 && (
            <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-zinc-100">
                <h2 className="font-bold text-zinc-900">Campagnes publicitaires</h2>
                <p className="text-xs text-zinc-400 mt-0.5">Top 5 campagnes par nombre de visites</p>
              </div>
              <div className="divide-y divide-zinc-50">
                {campaignStats.map((c, i) => (
                  <div key={c.name} className="flex items-center gap-4 px-6 py-3">
                    <div className={`flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-black text-white ${
                      i === 0 ? 'bg-amber-400' : i === 1 ? 'bg-zinc-400' : i === 2 ? 'bg-orange-400' : 'bg-zinc-200 text-zinc-500'
                    }`}>{i + 1}</div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-sm font-semibold text-zinc-800 truncate">{c.name}</p>
                        <p className="text-sm font-black text-zinc-700 shrink-0 ml-2">{c.count}</p>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-zinc-100">
                        <div className="h-1.5 rounded-full bg-violet-400 transition-all" style={{ width: `${c.pct}%` }} />
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-bold text-zinc-400 w-10 text-right">{c.pct}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Commandes par statut ── */}
      <div>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-bold text-zinc-900">Commandes par statut</h2>
          <Link href="/dashboard/orders" className="inline-flex items-center gap-1 text-sm font-semibold text-violet-700 hover:text-violet-900">
            Voir toutes <span aria-hidden>→</span>
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Object.keys(STATUS_LABELS).map(key => {
            const s = byStatus.find(x => x.key === key) ?? { key, label: STATUS_LABELS[key], color: STATUS_COLORS[key], count: 0, total: 0 }
            const tint = STATUS_TINTS[key] ?? { tint: 'bg-zinc-50', text: 'text-zinc-800', dot: 'bg-zinc-400' }
            return (
              <Link
                key={key}
                href={`/dashboard/orders?status=${key}&range=${range}${from ? `&from=${from}` : ''}${to ? `&to=${to}` : ''}`}
                className="group rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="flex items-center gap-2 text-sm font-semibold text-zinc-700">
                    <span className={`size-2.5 rounded-full ${tint.dot}`} />
                    {s.label}
                  </span>
                  <span className={`rounded-lg px-2 py-0.5 text-xs font-bold ${tint.tint} ${tint.text}`}>{s.count}</span>
                </div>
                <p className={`text-xl font-black tracking-tight ${tint.text}`}>{formatMoney(s.total, currency)}</p>
                <p className="mt-1 text-xs text-zinc-400">
                  {s.count === 0 ? 'Aucune commande' : `${s.count} commande${s.count > 1 ? 's' : ''} · ouvrir`}
                </p>
              </Link>
            )
          })}
        </div>
      </div>

      {/* ── Répartition par statut ── */}
      <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-100">
          <h2 className="font-bold text-zinc-900">Répartition par statut</h2>
          <p className="text-xs text-zinc-400 mt-0.5">Nombre de commandes et montant total pour chaque statut</p>
        </div>
        <div className="divide-y divide-zinc-50">
          {byStatus.length === 0 ? (
            <p className="px-6 py-8 text-center text-sm text-zinc-400">Aucune commande sur cette période</p>
          ) : (
            byStatus.map(s => (
              <div key={s.key} className="flex items-center justify-between px-6 py-4">
                <div className="flex items-center gap-3">
                  <span className="size-3 rounded-full shrink-0" style={{ background: s.color }} />
                  <div>
                    <p className="text-sm font-semibold text-zinc-800">{s.label}</p>
                    <p className="text-xs text-zinc-400">{s.count} commande{s.count > 1 ? 's' : ''}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-black text-zinc-900">{formatMoney(s.total, currency)}</p>
                  <p className="text-xs text-zinc-400">
                    {totalOrders > 0 ? Math.round((s.count / totalOrders) * 100) : 0}%
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* ── Meilleurs jours ── */}
      {topDays.length > 0 && (
        <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-100">
            <h2 className="font-bold text-zinc-900">Meilleurs jours</h2>
            <p className="text-xs text-zinc-400 mt-0.5">Jours avec le chiffre d'affaires le plus élevé</p>
          </div>
          <div className="divide-y divide-zinc-50">
            {topDays.map((d, i) => (
              <div key={d.date} className="flex items-center justify-between px-6 py-4">
                <div className="flex items-center gap-3">
                  <div className={`flex size-8 items-center justify-center rounded-xl text-sm font-black text-white ${
                    i === 0 ? 'bg-amber-400' : i === 1 ? 'bg-zinc-400' : 'bg-orange-400'
                  }`}>{i + 1}</div>
                  <div>
                    <p className="text-sm font-semibold text-zinc-800">
                      {new Date(`${d.date}T12:00:00`).toLocaleDateString('fr-FR', {
                        weekday: 'long', day: 'numeric', month: 'long'
                      })}
                    </p>
                    <p className="text-xs text-zinc-400">{d.count} commande{d.count > 1 ? 's' : ''} · {d.delivered} livrée{d.delivered > 1 ? 's' : ''}</p>
                  </div>
                </div>
                <p className="text-sm font-black text-violet-700">{formatMoney(d.revenue, currency)}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

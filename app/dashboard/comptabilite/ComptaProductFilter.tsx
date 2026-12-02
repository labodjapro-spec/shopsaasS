'use client'

import { useRouter } from 'next/navigation'
import { Package, X } from 'lucide-react'

type Product = { id: string; title: string; images: string[] }

export default function ComptaProductFilter({
  products,
  selectedProductId,
  range,
  from,
  to,
}: {
  products: Product[]
  selectedProductId: string | null
  range: string
  from?: string
  to?: string
}) {
  const router = useRouter()

  function buildHref(productId: string | null) {
    const p = new URLSearchParams()
    p.set('range', range)
    if (from) p.set('from', from)
    if (to) p.set('to', to)
    if (productId) p.set('product', productId)
    return `/dashboard/comptabilite?${p.toString()}`
  }

  function onChange(e: React.ChangeEvent<HTMLSelectElement>) {
    router.push(buildHref(e.target.value || null))
  }

  if (products.length === 0) return null

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 shadow-sm">
        <Package className="size-4 text-violet-500 shrink-0" />
        <select
          value={selectedProductId ?? ''}
          onChange={onChange}
          className="text-sm font-semibold text-zinc-700 bg-transparent outline-none cursor-pointer pr-2 min-w-[180px]"
          aria-label="Filtrer par produit"
        >
          <option value="">Tous les produits</option>
          {products.map(p => (
            <option key={p.id} value={p.id}>{p.title}</option>
          ))}
        </select>
      </div>

      {selectedProductId && (
        <a
          href={buildHref(null)}
          className="flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-xs font-semibold text-zinc-500 shadow-sm hover:border-red-200 hover:text-red-600 transition-colors"
        >
          <X className="size-3.5" />
          Effacer le filtre
        </a>
      )}
    </div>
  )
}

import { useParams, Link } from 'react-router'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { catalogListSchema, type CatalogKind, type CatalogItem } from '@manuscript/contracts'
import { CatalogCard, HttpClient, useAuth, useFavorites, userErrorMessage } from '@manuscript/browser'
import { toast } from 'sonner'
import { useTerminal } from './context'
import { CatalogRequestDialog } from './request-dialog'

const pages: Record<string, { kind: CatalogKind; title: string; lead: string; note: string }> = {
  collection: { kind: 'tea', title: 'Чайная коллекция', lead: 'Листья, в которых живут истории.', note: 'От первого аромата до последнего пролива — найдите свой чай.' },
  spaces: { kind: 'space', title: 'Чайные пространства', lead: 'Места, где можно просто быть.', note: 'Для тихих ритуалов, долгих разговоров и встреч с собой.' },
  events: { kind: 'event', title: 'Встречаемся за чаем', lead: 'Хорошие истории случаются вместе.', note: 'Предстоящие события. Дата и время указаны по Берлину.' },
}
const http = new HttpClient()
export function CatalogPage() {
  const { section } = useParams()
  const page = pages[section ?? '']
  const auth = useAuth()
  const [selected, setSelected] = useState<CatalogItem | null>(null)
  const terminal = useTerminal()
  const favorites = useFavorites()
  const catalog = useQuery({ queryKey: ['catalog', page?.kind], enabled: Boolean(page), queryFn: ({ signal }) => http.request('/api/catalog?kind=' + page.kind, catalogListSchema, { signal }) })
  async function toggle(id: string) {
    if (!auth.user) { terminal.openAuth('login'); return }
    try { await favorites.toggle({ id, remove: favorites.contains(id) }) } catch (error) { toast.error(userErrorMessage(error, 'Не удалось изменить избранное')) }
  }
  if (!page) return <main data-testid="public-catalog-catalog-page" className="catalog-page" id="main-content"><h1 data-testid="public-catalog-title">Страница не найдена</h1><Link data-testid="public-catalog-link" to="/">На главную</Link></main>
  return <main data-testid="public-catalog-catalog-page-2" id="main-content" className="catalog-page"><title>{page.title + ' — Манускрипт чая'}</title><meta name="description" content={page.note} /><div data-testid="public-catalog-catalog-heading" className="catalog-heading"><Link data-testid="public-catalog-back-link" to="/" className="back-link">Главная / {page.title}</Link><span data-testid="public-catalog-eyebrow" className="eyebrow">{page.lead}</span><h1 data-testid="public-catalog-title-2">{page.title}</h1><p data-testid="public-catalog-p">{page.note}</p></div>{catalog.isPending ? <div data-testid="public-catalog-loading" className="catalog-state" role="status">Открываем новую главу…</div> : catalog.isError ? <div data-testid="public-catalog-error" className="catalog-state" role="alert"><p data-testid="public-catalog-p-2">Не удалось загрузить каталог.</p><button data-testid="public-catalog-retry" className="text-link" onClick={() => void catalog.refetch()}>Попробовать ещё раз</button></div> : !catalog.data.items.length ? <div data-testid="public-catalog-catalog-state" className="catalog-state"><p data-testid="public-catalog-p-3">{page.kind === 'event' ? 'Новые встречи ещё впереди.' : 'Эта глава скоро наполнится.'}</p><span data-testid="public-catalog-span">Следите за обновлениями пространства.</span></div> : <div data-testid="public-catalog-catalog-list" className="catalog-list">{catalog.data.items.map((item) => <CatalogCard key={item.id} item={item} onAction={() => setSelected(item)} favorite={favorites.contains(item.id)} saving={favorites.saving} onFavorite={page.kind === 'tea' ? () => void toggle(item.id) : undefined} />)}</div>}<CatalogRequestDialog item={selected} onClose={() => setSelected(null)} /></main>
}


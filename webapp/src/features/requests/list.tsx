import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { catalogListSchema, orderInputSchema, participantsInputSchema, requestListSchema, requestResponseSchema, successSchema, type CatalogKind, type CustomerRequest } from '@manuscript/contracts'
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, Input, sessionQueryKeys, useAuth, userErrorMessage } from '@manuscript/browser'
import { Pencil, Send, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Delivery } from './form'
import { money } from './format'
import './requests.css'

const statusNames = { draft: 'Черновик', processing: 'В обработке', confirmed: 'Подтверждено', completed: 'Обработан', cancelled: 'Отменено' }
type Action = { item: CustomerRequest; type: 'submit' | 'cancel' | 'delete' | 'order' | 'participants' | 'confirm' }

export function RequestList({ kind, admin = false }: { kind: CatalogKind; admin?: boolean }) {
  const auth = useAuth()
  const queryClient = useQueryClient()
  const [action, setAction] = useState<Action | null>(null)
  const [filters, setFilters] = useState({ space: '', from: '', to: '' })
  const prefix = admin ? '/api/admin/requests' : '/api/requests'
  const query = useQuery({ queryKey: [...sessionQueryKeys.all, 'requests', auth.user?.id, admin, kind, filters], queryFn: ({ signal }) => auth.transport.request(prefix + '?' + new URLSearchParams({ kind, ...(admin && kind === 'space' ? Object.fromEntries(Object.entries(filters).filter(([, value]) => value)) : {}) }), requestListSchema, { signal }), refetchInterval: 30_000 })
  async function refreshed() {
    setAction(null)
    await queryClient.invalidateQueries({ queryKey: sessionQueryKeys.all })
    await queryClient.invalidateQueries({ queryKey: ['catalog'] })
    toast.success('Заявка сохранена')
  }
  const mutation = useMutation({ mutationFn: async (target: Action) => {
    if (target.type === 'delete') return auth.transport.request(prefix + '/' + target.item.id, successSchema, { method: 'DELETE' })
    return auth.transport.request(prefix + '/' + target.item.id + (admin ? '/status' : target.type === 'submit' ? '/submit' : '/cancel'), requestResponseSchema, { method: 'POST', body: admin ? { status: target.type === 'cancel' ? 'cancelled' : kind === 'tea' ? 'completed' : 'confirmed' } : {} })
  }, onSuccess: refreshed })
  return <section data-testid={'requests-' + kind}>
    {admin && kind === 'space' && <div className="request-filters"><label>Пространство<Input data-testid="booking-filter-space" value={filters.space} onChange={(event) => setFilters({ ...filters, space: event.target.value })} /></label><label>От · время Берлина<Input data-testid="booking-filter-from" type="datetime-local" value={filters.from} onChange={(event) => setFilters({ ...filters, from: event.target.value })} /></label><label>До · время Берлина<Input data-testid="booking-filter-to" type="datetime-local" min={filters.from} value={filters.to} onChange={(event) => setFilters({ ...filters, to: event.target.value })} /></label></div>}
    {query.isPending ? <p role="status">Загружаем заявки…</p> : query.isError ? <div role="alert"><p>{userErrorMessage(query.error)}</p><Button onClick={() => void query.refetch()}>Повторить</Button></div> : !query.data.items.length ? <div className="workspace-empty"><p>Заявок пока нет.</p>{!admin && <a className="text-link" href={kind === 'tea' ? '/collection' : kind === 'space' ? '/spaces' : '/events'}>Открыть каталог</a>}</div> : <div className="request-list">{query.data.items.map((item) => <article data-testid={'request-' + item.id} key={item.id} className="request-card">
      <header><h2>{item.kind === 'tea' ? 'Заказ чая' : item.name}</h2><span data-testid={'request-status-' + item.id} className="request-status">{statusNames[item.status]}</span></header><p className="request-hint">№ {item.id}</p>
      {admin && <div><p>{item.user.nickname}</p><p><a href={'mailto:' + item.user.email}>{item.user.email}</a></p>{item.user.telegram && <p>Telegram: {item.user.telegram}</p>}</div>}
      {item.lines.length > 0 && <ul>{item.lines.map((line) => <li key={line.teaId}>{line.name} — {line.grams} г · {money(Number(line.unitPrice) * line.grams)}</li>)}</ul>}
      {item.startsAt && <p>{new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Berlin', dateStyle: 'long', timeStyle: 'short' }).format(new Date(item.startsAt))}{item.endsAt ? ' — ' + new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Berlin', timeStyle: 'short' }).format(new Date(item.endsAt)) : ''} · Берлин{item.allDay ? ' · Весь день' : ''}</p>}
      {item.participants !== null && <p>Участников: {item.participants}</p>}
      <p>Сумма: {money(item.total)}</p>{item.kind === 'tea' && <p>{item.pickup ? 'Самовывоз' : 'Доставка: ' + item.address}{!item.pickup && <span className="request-hint"> · Стоимость доставки рассчитает администратор</span>}</p>}
      {admin && item.notificationState !== 'none' && <p className="request-hint">{item.notificationState === 'sent' ? 'Уведомление отправлено в Telegram' : 'Уведомление ожидает отправки в Telegram'}</p>}
      <div className="request-actions">
        {kind === 'tea' && (admin ? item.status === 'processing' : item.status === 'draft') && <Button data-testid={'request-edit-' + item.id} variant="outline" aria-label="Изменить заказ" onClick={() => setAction({ item, type: 'order' })}><Pencil size={16} />Изменить</Button>}
        {admin && kind === 'event' && ['processing', 'confirmed'].includes(item.status) && <Button variant="outline" onClick={() => setAction({ item, type: 'participants' })}><Pencil size={16} />Участники</Button>}
        {!admin && item.status === 'draft' && <><Button data-testid={'request-delete-' + item.id} variant="outline" aria-label="Удалить черновик" onClick={() => { mutation.reset(); setAction({ item, type: 'delete' }) }}><Trash2 size={16} /></Button><Button data-testid={'request-submit-' + item.id} aria-label="Отправить заказ" onClick={() => { mutation.reset(); setAction({ item, type: 'submit' }) }}><Send size={16} />Отправить</Button></>}
        {admin && item.status === 'processing' && <Button onClick={() => { mutation.reset(); setAction({ item, type: 'confirm' }) }}>{kind === 'tea' ? 'Обработан' : 'Подтвердить'}</Button>}
        {(item.status === 'processing' || admin && item.status === 'confirmed') && <Button data-testid={'request-cancel-' + item.id} variant="outline" onClick={() => { mutation.reset(); setAction({ item, type: 'cancel' }) }}><X size={16} />Отменить</Button>}
      </div>
    </article>)}</div>}
    <Dialog open={Boolean(action)} onOpenChange={(open) => { if (!open && !mutation.isPending) setAction(null) }}><DialogContent data-testid="request-action-dialog" className="request-dialog"><DialogTitle>{action?.type === 'order' || action?.type === 'participants' ? 'Изменить заявку' : action?.type === 'submit' ? 'Отправить заказ?' : action?.type === 'confirm' ? 'Завершить обработку?' : action?.type === 'delete' ? 'Удалить черновик?' : 'Отменить заявку?'}</DialogTitle><DialogDescription>{action?.type === 'submit' ? 'После отправки вы не сможете редактировать заказ. Заказ поступит администратору, а чай будет зарезервирован.' : action?.type === 'cancel' ? 'Зарезервированный чай, время или места освободятся.' : 'Проверьте данные перед сохранением.'}</DialogDescription>
      {action?.type === 'order' ? <OrderEditor item={action.item} admin={admin} onSaved={() => void refreshed()} onCancel={() => setAction(null)} /> : action?.type === 'participants' ? <ParticipantsEditor item={action.item} onSaved={() => void refreshed()} /> : <>{mutation.isError && <p className="form-error" role="alert">{userErrorMessage(mutation.error)}</p>}<div className="request-buttons"><Button data-testid="request-confirm-action" disabled={mutation.isPending} onClick={() => action && mutation.mutate(action)}>{mutation.isPending ? 'Сохраняем…' : action?.type === 'submit' ? 'Подтвердить' : action?.type === 'delete' ? 'Удалить' : action?.type === 'cancel' ? 'Отменить заявку' : 'Подтвердить'}</Button><Button data-testid="request-cancel-action" type="button" variant="outline" disabled={mutation.isPending} onClick={() => setAction(null)}>{action?.type === 'submit' ? 'Отмена' : 'Отменить'}</Button></div></>}
    </DialogContent></Dialog>
  </section>
}

function OrderEditor({ item, admin, onSaved, onCancel }: { item: CustomerRequest; admin: boolean; onSaved: () => void; onCancel: () => void }) {
  const auth = useAuth()
  const [lines, setLines] = useState(item.lines.map((line) => ({ teaId: line.teaId, grams: line.grams })))
  const [pickup, setPickup] = useState(item.pickup)
  const [address, setAddress] = useState(item.address)
  const catalog = useQuery({ queryKey: [...sessionQueryKeys.all, 'order-teas', admin], queryFn: ({ signal }) => auth.transport.request((admin ? '/api/admin/catalog' : '/api/catalog') + '?kind=tea', catalogListSchema, { signal }) })
  const input = orderInputSchema.safeParse({ lines, pickup, address })
  const mutation = useMutation({ mutationFn: () => auth.transport.request((admin ? '/api/admin/requests/' : '/api/requests/') + item.id, requestResponseSchema, { method: 'PUT', body: input.success ? input.data : undefined }), onSuccess: onSaved })
  const total = lines.reduce((sum, line) => sum + line.grams * Number((item.status === 'processing' ? item.lines.find((old) => old.teaId === line.teaId)?.unitPrice : undefined) ?? catalog.data?.items.find((tea) => tea.id === line.teaId)?.pricePerGram ?? 0), 0)
  function submit(event: FormEvent) { event.preventDefault(); if (input.success && !mutation.isPending) mutation.mutate() }
  if (catalog.isPending) return <p role="status">Загружаем чай…</p>
  if (catalog.isError) return <div role="alert"><p>{userErrorMessage(catalog.error)}</p><Button onClick={() => void catalog.refetch()}>Повторить</Button></div>
  return <form className="request-form" onSubmit={submit}>{lines.map((line, index) => <div className="request-order-line" key={index}><label>Чай<select value={line.teaId} onChange={(event) => setLines(lines.map((value, position) => position === index ? { ...value, teaId: event.target.value } : value))}>{!catalog.data.items.some((tea) => tea.id === line.teaId) && <option value={line.teaId}>{item.lines.find((old) => old.teaId === line.teaId)?.name ?? 'Чай недоступен'}</option>}{catalog.data.items.filter((tea) => tea.published).map((tea) => <option key={tea.id} value={tea.id}>{tea.name}</option>)}</select></label><label>Вес, г<Input type="number" min={10} step={10} required value={line.grams} onChange={(event) => setLines(lines.map((value, position) => position === index ? { ...value, grams: Number(event.target.value) } : value))} /></label><Button type="button" size="icon" variant="ghost" aria-label="Удалить позицию" onClick={() => setLines(lines.filter((_, position) => position !== index))}><Trash2 size={16} /></Button></div>)}<Button type="button" variant="outline" disabled={!catalog.data.items.some((tea) => tea.published && !lines.some((line) => line.teaId === tea.id))} onClick={() => { const tea = catalog.data.items.find((tea) => tea.published && !lines.some((line) => line.teaId === tea.id)); if (tea) setLines([...lines, { teaId: tea.id, grams: 10 }]) }}>Добавить позицию</Button><p>Итого: {money(total)}</p><Delivery pickup={pickup} address={address} onPickup={setPickup} onAddress={setAddress} />{!input.success && <p className="form-error">{input.error.issues[0]?.message}</p>}{mutation.isError && <p role="alert" className="form-error">{userErrorMessage(mutation.error)}</p>}<div className="request-buttons"><Button type="submit" disabled={!input.success || mutation.isPending}>Сохранить</Button><Button type="button" variant="outline" onClick={onCancel}>Отменить</Button></div></form>
}

function ParticipantsEditor({ item, onSaved }: { item: CustomerRequest; onSaved: () => void }) {
  const auth = useAuth()
  const [participants, setParticipants] = useState(String(item.participants))
  const input = participantsInputSchema.safeParse({ participants: Number(participants) })
  const mutation = useMutation({ mutationFn: () => auth.transport.request('/api/admin/requests/' + item.id + '/participants', requestResponseSchema, { method: 'PUT', body: { participants: Number(participants) } }), onSuccess: onSaved })
  return <form className="request-form" onSubmit={(event) => { event.preventDefault(); if (input.success && !mutation.isPending) mutation.mutate() }}><label htmlFor="participants-edit">Количество участников</label><Input id="participants-edit" type="number" min={1} step={1} required value={participants} onChange={(event) => setParticipants(event.target.value)} /><p>Итого: {money(Number(item.unitPrice) * Number(participants))}</p>{mutation.isError && <p className="form-error" role="alert">{userErrorMessage(mutation.error)}</p>}<Button type="submit" disabled={!input.success || mutation.isPending}>Сохранить</Button></form>
}

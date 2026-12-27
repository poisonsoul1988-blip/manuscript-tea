import { lazy, Suspense, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { attendanceInputSchema, availabilitySchema, bookingInputSchema, catalogResponseSchema, draftItemInputSchema, requestListSchema, requestResponseSchema, type CatalogItem, type CustomerRequest } from '@manuscript/contracts'
import { Button, Input, sessionQueryKeys, useAuth, userErrorMessage } from '@manuscript/browser'
import './requests.css'
import { money } from './format'

const Calendar = lazy(() => import('./booking-calendar'))

export function RequestForm({ itemId, onSaved, onCancel }: { itemId: string; onSaved: (message: string, kind: CatalogItem['kind']) => void; onCancel: () => void }) {
  const auth = useAuth()
  const catalog = useQuery({ queryKey: ['catalog-item', itemId], queryFn: ({ signal }) => auth.transport.request('/api/catalog/' + itemId, catalogResponseSchema, { signal }) })
  const drafts = useQuery({ queryKey: [...sessionQueryKeys.all, 'requests', auth.user?.id, 'tea'], queryFn: ({ signal }) => auth.transport.request('/api/requests?kind=tea', requestListSchema, { signal }) })
  if (catalog.isPending || drafts.isPending) return <p role="status">Загружаем данные…</p>
  if (catalog.isError || drafts.isError) return <div role="alert"><p>{userErrorMessage(catalog.error ?? drafts.error)}</p><Button onClick={() => { void catalog.refetch(); void drafts.refetch() }}>Повторить</Button></div>
  return <CreateRequest key={itemId} item={catalog.data.item} draft={drafts.data.items.find((item) => item.status === 'draft')} onSaved={onSaved} onCancel={onCancel} />
}

function CreateRequest({ item, draft, onSaved, onCancel }: { item: CatalogItem; draft?: CustomerRequest; onSaved: (message: string, kind: CatalogItem['kind']) => void; onCancel: () => void }) {
  const auth = useAuth()
  const queryClient = useQueryClient()
  const [id] = useState(() => crypto.randomUUID())
  const [quantity, setQuantity] = useState(item.kind === 'tea' ? '10' : '1')
  const [pickup, setPickup] = useState(draft?.pickup ?? false)
  const [address, setAddress] = useState(draft?.address ?? '')
  const [selected, setSelected] = useState<Date>()
  const [month, setMonth] = useState(() => new Date())
  const [startHour, setStartHour] = useState(10)
  const [endHour, setEndHour] = useState(11)
  const [allDay, setAllDay] = useState(false)
  const [now] = useState(() => berlinTime(new Date()))
  const date = selected ? calendarDate(selected) : ''
  const available = useQuery({ queryKey: [...sessionQueryKeys.all, 'availability', item.id, calendarDate(month).slice(0, 7)], enabled: item.kind === 'space', queryFn: ({ signal }) => auth.transport.request('/api/requests/availability?itemId=' + item.id + '&date=' + calendarDate(month), availabilitySchema, { signal }), refetchInterval: 30_000 })
  const hours = Array.from({ length: 12 }, (_, index) => index + 10)
  const free = (day: string, hour: number) => day + 'T' + String(hour).padStart(2, '0') + ':00' > now && !available.data?.occupied.some((interval) => berlinTime(new Date(interval.startsAt)) < day + 'T' + String(hour + 1).padStart(2, '0') + ':00' && berlinTime(new Date(interval.endsAt)) > day + 'T' + String(hour).padStart(2, '0') + ':00')
  const max = item.kind === 'tea' ? Math.max(0, Math.floor(((item.quantityGrams ?? 0) - (draft?.lines.find((line) => line.teaId === item.id)?.grams ?? 0)) / 10) * 10) : item.availablePlaces ?? item.capacity ?? 0
  const number = Number(quantity)
  const price = item.kind === 'tea' ? item.pricePerGram : item.kind === 'event' ? item.participationPrice : allDay ? item.pricePerDay : item.pricePerHour
  const total = Number(price ?? 0) * (item.kind === 'space' ? allDay ? 1 : endHour - startHour : number)
  const input = item.kind === 'tea' ? draftItemInputSchema.safeParse({ teaId: item.id, grams: number, quotedPrice: price ?? undefined, pickup, address }) : item.kind === 'event' ? attendanceInputSchema.safeParse({ id, itemId: item.id, participants: number, quotedPrice: price ?? undefined }) : bookingInputSchema.safeParse({ id, itemId: item.id, date, startHour, endHour, allDay, quotedPrice: price ?? undefined })
  const valid = input.success && price !== null && (item.kind === 'space' ? Boolean(date) && available.isSuccess && !available.isFetching && hours.filter((hour) => allDay || hour >= startHour && hour < endHour).every((hour) => free(date, hour)) : number <= max)
  const mutation = useMutation({ mutationFn: () => {
    if (!input.success) throw new Error('Invalid form')
    return auth.transport.request('/api/requests/' + (item.kind === 'tea' ? 'draft/items' : item.kind === 'event' ? 'attendance' : 'bookings'), requestResponseSchema, { method: 'POST', body: input.data })
  }, onSuccess: async () => {
    await queryClient.invalidateQueries({ queryKey: sessionQueryKeys.all })
    await queryClient.invalidateQueries({ queryKey: ['catalog-item', item.id] })
    onSaved(item.kind === 'tea' ? item.name + ', ' + number + ' г — добавлен в заказ' : item.kind === 'space' ? 'Бронь пространства «' + item.name + '» создана' : 'Заявка на мероприятие «' + item.name + '» создана', item.kind)
  }, onError: () => { if (item.kind === 'space') void available.refetch(); void queryClient.invalidateQueries({ queryKey: ['catalog-item', item.id] }) } })
  function submit(event: FormEvent) { event.preventDefault(); if (valid && !mutation.isPending) mutation.mutate() }
  return <form data-testid="request-form" className="request-form" onSubmit={submit}>
    <h2>{item.name}</h2>
    {item.kind === 'space' ? <>
      <p className="request-hint">Один день · 10:00–22:00 · время Берлина · минимум 1 час</p>
      {available.isError ? <div role="alert"><p>Не удалось загрузить доступное время.</p><Button type="button" onClick={() => void available.refetch()}>Повторить</Button></div> : <Suspense fallback={<p role="status">Загружаем календарь…</p>}><Calendar selected={selected} onSelect={(day) => { setSelected(day); setAllDay(false); const first = day ? hours.find((hour) => free(calendarDate(day), hour)) : undefined; if (first !== undefined) { setStartHour(first); setEndHour(first + 1) } }} month={month} onMonthChange={(next) => { setMonth(next); setSelected(undefined); setAllDay(false) }} disabled={(day) => available.isPending || !hours.some((hour) => free(calendarDate(day), hour))} /></Suspense>}
      {date && <p data-testid="booking-availability" className="request-hint" role="status">{available.isFetching ? 'Проверяем время…' : 'Свободное начало: ' + hours.filter((hour) => free(date, hour)).map((hour) => hour + ':00').join(', ')}</p>}
      <div className="request-time"><label>С<select data-testid="booking-start" value={startHour} disabled={allDay || !date} onChange={(event) => { const hour = Number(event.target.value); setStartHour(hour); setEndHour(hour + 1) }}>{hours.map((hour) => <option key={hour} value={hour} disabled={!date || !free(date, hour)}>{hour}:00</option>)}</select></label><label>До<select data-testid="booking-end" value={endHour} disabled={allDay || !date} onChange={(event) => setEndHour(Number(event.target.value))}>{hours.map((hour) => hour + 1).map((hour) => <option key={hour} value={hour} disabled={hour <= startHour || !hours.filter((value) => value >= startHour && value < hour).every((value) => free(date, value))}>{hour}:00</option>)}</select></label></div>
      <label className="request-check"><input data-testid="booking-all-day" type="checkbox" checked={allDay} disabled={!date || !hours.every((hour) => free(date, hour))} onChange={(event) => setAllDay(event.target.checked)} />Весь день</label>
    </> : <>
      {item.startsAt && <p>{new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Berlin', dateStyle: 'long', timeStyle: 'short' }).format(new Date(item.startsAt))} · Берлин</p>}
      <label htmlFor="request-quantity">{item.kind === 'tea' ? 'Вес, г' : 'Количество человек'}</label><Input data-testid="request-quantity" id="request-quantity" type="number" min={item.kind === 'tea' ? 10 : 1} max={max} step={item.kind === 'tea' ? 10 : 1} required value={quantity} onChange={(event) => setQuantity(event.target.value)} />
      <p className="request-hint">{item.kind === 'tea' ? 'Доступно для добавления: ' + max + ' г. Шаг — 10 г.' : 'Свободных мест: ' + max}</p>
    </>}
    <p data-testid="request-total" className="request-total">{price === null ? 'Стоимость уточняется. Оформление пока недоступно.' : 'Итого: ' + money(total)}</p>
    {item.kind === 'tea' && <Delivery pickup={pickup} address={address} onPickup={setPickup} onAddress={setAddress} />}
    {!input.success && <p className="request-hint">{input.error.issues[0]?.message}</p>}
    {mutation.isError && <p data-testid="request-error" role="alert" className="form-error">{userErrorMessage(mutation.error)}</p>}
    <div className="request-buttons"><Button data-testid="request-save" disabled={!valid || mutation.isPending} type="submit">{mutation.isPending ? 'Сохраняем…' : item.kind === 'tea' ? 'Добавить' : 'Подтвердить'}</Button><Button type="button" variant="outline" disabled={mutation.isPending} onClick={onCancel}>Отменить</Button></div>
  </form>
}

export function Delivery({ pickup, address, onPickup, onAddress }: { pickup: boolean; address: string; onPickup: (value: boolean) => void; onAddress: (value: string) => void }) {
  return <div className="request-delivery"><label htmlFor="delivery-address">Адрес доставки</label><Input data-testid="delivery-address" id="delivery-address" autoComplete="street-address" required={!pickup} disabled={pickup} maxLength={1000} value={address} onChange={(event) => onAddress(event.target.value)} /><p className="request-hint">Стоимость доставки рассчитает администратор.</p><label className="request-check"><input data-testid="delivery-pickup" type="checkbox" checked={pickup} onChange={(event) => onPickup(event.target.checked)} />Самовывоз</label></div>
}
function calendarDate(value: Date) { return value.getFullYear() + '-' + String(value.getMonth() + 1).padStart(2, '0') + '-' + String(value.getDate()).padStart(2, '0') }
function berlinTime(value: Date) { return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(value).replace(' ', 'T') }

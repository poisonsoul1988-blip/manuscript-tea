import { useState, type FormEvent } from 'react'
import { NavLink, useParams, Link } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { CatalogCard, PasswordField, useAuth, useFavorites, Button, userErrorMessage } from '@manuscript/browser'
import { changePasswordRequestSchema, successSchema } from '@manuscript/contracts'
import { toast } from 'sonner'
import { Typography } from '@/components/typography'
import { RequestList } from '@/features/requests'

const sections = [{ path: 'favorites', title: 'Избранное' }, { path: 'orders', title: 'Заказы' }, { path: 'bookings', title: 'Бронь' }, { path: 'events', title: 'Мероприятия' }, { path: 'password', title: 'Сменить пароль' }]
export function AccountPage() {
  const { page = 'favorites' } = useParams()
  const section = sections.find((item) => item.path === page)
  return <><nav data-testid="account-workspace-tabs" className="workspace-tabs" aria-label="Личный кабинет">{sections.map((item) => <NavLink data-testid={'account-tab-' + item.path} key={item.path} to={'/account/' + item.path}>{item.title}</NavLink>)}</nav><main data-testid="account-workspace-content" className="workspace-content"><title>{(section?.title ?? 'Личный кабинет') + ' — Манускрипт чая'}</title><Typography data-testid="account-title" variant="h1">{section?.title ?? 'Страница не найдена'}</Typography>{page === 'favorites' ? <Favorites /> : page === 'password' ? <ChangePassword /> : page === 'orders' || page === 'bookings' || page === 'events' ? <RequestList key={page} kind={page === 'orders' ? 'tea' : page === 'bookings' ? 'space' : 'event'} /> : section ? <div data-testid="account-workspace-empty" className="workspace-empty"><Typography data-testid="account-typography" variant="h3">Эта глава появится позже</Typography><Typography data-testid="account-typography-2" tone="muted">Мы готовим возможность {page === 'orders' ? 'заказывать чай' : page === 'bookings' ? 'бронировать пространства' : 'записываться на мероприятия'}.</Typography><a data-testid="account-text-link" href={page === 'orders' ? '/collection' : page === 'bookings' ? '/spaces' : '/events'} className="text-link">Посмотреть каталог</a></div> : <Link data-testid="account-link" to="/account/favorites">В избранное</Link>}</main></>
}
function Favorites() {
  const favorites = useFavorites()
  if (favorites.isPending) return <div data-testid="account-favorites-loading" className="workspace-empty" role="status">Загружаем избранное…</div>
  if (favorites.isError) return <div data-testid="account-favorites-error" className="workspace-empty" role="alert"><Typography data-testid="account-favorites-typography">Не удалось загрузить избранное</Typography><Button data-testid="account-favorites-retry" onClick={() => void favorites.refetch()}>Повторить</Button></div>
  return !favorites.data?.items.length ? <div data-testid="account-favorites-workspace-empty" className="workspace-empty"><Typography data-testid="account-favorites-typography-2" variant="h3">Здесь будет ваш любимый чай</Typography><Typography data-testid="account-favorites-typography-3" tone="muted">Нажмите на сердце в коллекции, чтобы сохранить чай.</Typography><a data-testid="account-favorites-text-link" href="/collection" className="text-link">Открыть коллекцию</a></div> : <div data-testid="account-favorites-list" className="account-catalog">{favorites.data.items.map((item) => <CatalogCard key={item.id} item={item} favorite saving={favorites.saving} onFavorite={() => void favorites.toggle({ id: item.id, remove: true }).catch((error: unknown) => toast.error(userErrorMessage(error, 'Не удалось удалить чай')))} />)}</div>
}
function ChangePassword() {
  const auth = useAuth()
  const [values, setValues] = useState({ currentPassword: '', password: '', confirm: '' })
  const mutation = useMutation({ mutationFn: () => auth.transport.request('/api/auth/password', successSchema, { method: 'POST', body: changePasswordRequestSchema.parse(values) }), onSuccess: async () => { await auth.logout(); toast.success('Пароль изменён. Войдите снова с новым паролем') } })
  const valid = changePasswordRequestSchema.safeParse(values).success && values.password === values.confirm
  function submit(event: FormEvent) { event.preventDefault(); if (valid && !mutation.isPending) mutation.mutate() }
  return <form data-testid="account-password-password-form" className="password-form" onSubmit={submit}><Typography data-testid="account-password-typography" tone="muted">После смены пароля потребуется войти снова на всех устройствах.</Typography><PasswordField testId="account-password-current" label="Текущий пароль" autoComplete="current-password" value={values.currentPassword} onChange={(value) => setValues((current) => ({ ...current, currentPassword: value }))} /><PasswordField testId="account-password-new" showRequirements label="Новый пароль" value={values.password} onChange={(value) => setValues((current) => ({ ...current, password: value }))} /><PasswordField testId="account-password-confirm" label="Подтвердите новый пароль" value={values.confirm} onChange={(value) => setValues((current) => ({ ...current, confirm: value }))} />{values.confirm && values.password !== values.confirm && <p data-testid="account-password-form-error" className="form-error">Пароли не совпадают</p>}{mutation.isError && <p data-testid="account-password-error" role="alert" className="form-error">{userErrorMessage(mutation.error)}</p>}<Button data-testid="account-password-submit" type="submit" disabled={!valid || mutation.isPending}>{mutation.isPending ? 'Сохраняем…' : 'Сменить пароль'}</Button></form>
}


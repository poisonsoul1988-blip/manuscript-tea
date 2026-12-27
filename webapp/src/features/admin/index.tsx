import { Navigate, NavLink, useParams } from 'react-router'
import { Typography } from '@/components/typography'
import { CatalogManagement } from './catalog'
import { UserManagement } from './users'
import { RequestList } from '@/features/requests'
const tabs = [{ path: 'users', title: 'Юзер Менеджмент' }, { path: 'tea', title: 'Каталог чая' }, { path: 'space', title: 'Чайные пространства' }, { path: 'event', title: 'Мероприятия' }, { path: 'orders', title: 'Заказы' }, { path: 'bookings', title: 'Бронь пространства' }, { path: 'attendance', title: 'Заявки на мероприятия' }]
export function AdminPage() {
  const { page = 'users' } = useParams()
  const tab = tabs.find((item) => item.path === page)
  if (page === 'docs') return <Navigate to="/docs" replace />
  return <><nav data-testid="admin-workspace-tabs" className="workspace-tabs" aria-label="Администрирование">{tabs.map((item) => <NavLink data-testid={'admin-tab-' + item.path} key={item.path} to={'/admin/' + item.path} className={({ isActive }) => isActive || (page === 'users' && item.path === 'users') ? 'active' : ''}>{item.title}</NavLink>)}</nav><main data-testid="admin-workspace-content" className="workspace-content"><title>{(tab?.title ?? 'Администрирование') + ' — Манускрипт чая'}</title><Typography data-testid="admin-title" variant="h1">{tab?.title ?? 'Страница не найдена'}</Typography>{page === 'users' ? <UserManagement /> : page === 'orders' || page === 'bookings' || page === 'attendance' ? <RequestList key={page} admin kind={page === 'orders' ? 'tea' : page === 'bookings' ? 'space' : 'event'} /> : page === 'tea' || page === 'space' || page === 'event' ? <CatalogManagement key={page} kind={page} /> : <Typography data-testid="admin-typography">Выберите раздел в меню.</Typography>}</main></>
}


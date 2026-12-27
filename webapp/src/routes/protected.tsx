import { useAuth, BrandMark } from '@manuscript/browser'
import { Link, Navigate, Outlet, useLocation } from 'react-router'
import { LogOut, ArrowUpRight } from 'lucide-react'
import { toast } from 'sonner'
import { Typography } from '@/components/typography'

export default function Protected() {
  const auth = useAuth()
  const location = useLocation()
  const admin = !location.pathname.startsWith('/account')
  if (auth.isBootstrapping) return <main data-testid="workspace-loading" className="workspace-message" role="status">Восстанавливаем сессию…</main>
  if (auth.sessionError) return <main data-testid="workspace-session-error" className="workspace-message"><Typography data-testid="workspace-typography" variant="h2">Не удалось проверить сессию</Typography><button data-testid="workspace-retry" onClick={() => void auth.retrySession()}>Повторить</button></main>
  if (!auth.user) return <Navigate to={'/login?next=' + encodeURIComponent(location.pathname + location.search + location.hash)} replace />
  async function logout() { try { await auth.logout() } catch { toast.error('Не удалось выйти. Попробуйте ещё раз') } }
  if (admin && auth.user.role === 'user') return <main data-testid="workspace-access-denied" className="workspace-message"><Typography data-testid="workspace-access-denied-title" variant="h1">Доступ для администраторов</Typography><Typography data-testid="workspace-typography-2">Этот аккаунт не имеет прав мастера или саппорта.</Typography><Link data-testid="workspace-link" to="/account/favorites">В личный кабинет</Link><button data-testid="workspace-logout" className="text-link" onClick={() => void logout()}>Выйти из аккаунта</button></main>
  return <div data-testid="workspace-workspace" className="workspace"><header data-testid="workspace-workspace-header" className="workspace-header"><a data-testid="workspace-workspace-brand" href="/" className="workspace-brand"><span className="workspace-brand-mark"><BrandMark /></span>Манускрипт чая</a><div data-testid="workspace-workspace-identity" className="workspace-identity"><span data-testid="workspace-span">{auth.user.nickname}</span><span data-testid="workspace-role-label" className="role-label">{auth.user.role === 'master' ? 'Мастер' : auth.user.role === 'support' ? 'Саппорт' : 'Личный кабинет'}</span><button data-testid="workspace-logout" aria-label="Выйти" onClick={() => void logout()}><LogOut size={18} /></button></div></header><div data-testid="workspace-workspace-subhead" className="workspace-subhead"><span data-testid="workspace-eyebrow" className="eyebrow">{admin ? 'Административное пространство' : 'Моя чайная история'}</span><a data-testid="workspace-workspace-site-link" href="/" className="workspace-site-link">На сайт<ArrowUpRight size={15} /></a></div><Outlet /></div>
}


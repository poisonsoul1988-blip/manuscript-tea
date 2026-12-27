import { AuthForm, useAuth, BrandMark } from '@manuscript/browser'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { Typography } from '@/components/typography'
import { loginDestination } from '@/lib/workspace-session'

export default function Login() {
  const auth = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const next = loginDestination(location.search)
  if (next === '/admin/docs' || /^\/docs([/?#]|$)/.test(next)) return <Navigate to="/docs" replace />
  if (auth.isBootstrapping) return <main data-testid="workspace-login-loading" className="workspace-message" role="status">Восстанавливаем сессию…</main>
  if (auth.user) return <Navigate to={next} replace />
  return <main data-testid="workspace-login-workspace-login" className="workspace-login"><title>Вход — Манускрипт чая</title><div data-testid="workspace-login-login-illustration" className="login-illustration"><a data-testid="workspace-login-workspace-brand" href="/" className="workspace-brand">Манускрипт чая</a><BrandMark /><Typography data-testid="workspace-login-typography" variant="lead">Каждая история<br />начинается с листа.</Typography></div><div data-testid="workspace-login-login-form" className="login-form"><span data-testid="workspace-login-eyebrow" className="eyebrow">{!next.startsWith('/account') ? 'Управление пространством' : 'Ваш чайный кабинет'}</span><Typography data-testid="workspace-login-title" variant="h1">С возвращением</Typography><Typography data-testid="workspace-login-typography-2" variant="bodySm" tone="muted">{!next.startsWith('/account') ? 'Вход для мастера и саппорта.' : 'Введите никнейм и пароль.'}</Typography><AuthForm mode="login" onSuccess={() => navigate(next, { replace: true })} /><a data-testid="workspace-login-text-link" href="/" className="text-link">Вернуться на сайт</a></div></main>
}


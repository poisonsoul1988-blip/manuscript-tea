import { useState, type ReactNode } from 'react'
import { Links, Meta, Outlet, Scripts, ScrollRestoration, useRouteError, isRouteErrorResponse, useLocation } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '@manuscript/browser'
import type { AuthAudience } from '@manuscript/contracts'
import { workspaceAudience } from './lib/workspace-session'
import { Toaster } from 'sonner'
import './production.css'
import '@manuscript/browser/styles.css'

export function Layout({ children }: { children: ReactNode }) {
  return <html lang="ru"><head><meta charSet="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="theme-color" content="#064b38" /><link rel="icon" type="image/svg+xml" href="/favicon.svg" /><Meta /><Links /></head><body>{children}<ScrollRestoration /><Scripts /></body></html>
}
export default function Root() {
  const location = useLocation()
  const audience = workspaceAudience(location.pathname, location.search)
  return <SessionWorkspace key={audience} audience={audience} />
}
function SessionWorkspace({ audience }: { audience: AuthAudience }) {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000 } } }))
  return <QueryClientProvider client={queryClient}><AuthProvider audience={audience}><Outlet /><Toaster position="top-center" richColors /></AuthProvider></QueryClientProvider>
}
export function HydrateFallback() {
  return <main data-testid="workspace-loading-loading" className="workspace-message" role="status">Открываем ваше чайное пространство…</main>
}
export function ErrorBoundary() {
  const error = useRouteError()
  return <main data-testid="page-error-workspace-message" className="workspace-message"><h1 data-testid="page-error-title">{isRouteErrorResponse(error) && error.status === 404 ? 'Страница не найдена' : 'Не удалось открыть страницу'}</h1><a data-testid="page-error-a" href="/">На главную</a></main>
}


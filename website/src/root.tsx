import { useState, type ReactNode } from 'react'
import { Links, Meta, Outlet, Scripts, ScrollRestoration, useRouteError, isRouteErrorResponse } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '@manuscript/browser'
import { Toaster } from 'sonner'
import '@/styles/production.css'
import '@manuscript/browser/styles.css'

export function Layout({ children }: { children: ReactNode }) {
  return <html lang="ru"><head><meta charSet="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="theme-color" content="#064b38" /><link rel="icon" type="image/svg+xml" href="/favicon.svg" /><Meta /><Links /></head><body><a data-testid="layout-skip-link" className="skip-link" href="#main-content">Перейти к содержанию</a>{children}<ScrollRestoration /><Scripts /></body></html>
}
export default function Root() {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 20_000 } } }))
  return <QueryClientProvider client={queryClient}><AuthProvider><Outlet /><Toaster position="top-center" richColors /></AuthProvider></QueryClientProvider>
}
export function ErrorBoundary() {
  const error = useRouteError()
  return <main data-testid="page-error-terminal-error" className="terminal-error" id="main-content"><h1 data-testid="page-error-title">{isRouteErrorResponse(error) && error.status === 404 ? 'Эта страница ещё не написана' : 'Не удалось открыть страницу'}</h1><a data-testid="page-error-a" href="/">Вернуться к началу</a></main>
}


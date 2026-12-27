import type { AuthAudience } from '@manuscript/contracts'

export function loginDestination(search: string) {
  const requested = new URLSearchParams(search).get('next')
  return requested && /^\/(account|admin|docs)(\/|[?#]|$)/.test(requested) && !requested.includes('\\') ? requested : '/admin'
}

export function workspaceAudience(pathname: string, search: string): AuthAudience {
  const destination = pathname === '/login' ? loginDestination(search) : pathname
  return destination === '/' || /^\/account(\/|[?#]|$)/.test(destination) ? 'client' : 'admin'
}

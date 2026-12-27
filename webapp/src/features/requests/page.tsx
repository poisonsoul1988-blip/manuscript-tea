import { useParams, useSearchParams } from 'react-router'
import { useEffect } from 'react'
import { useAuth, Button } from '@manuscript/browser'
import { RequestForm } from './form'

export function RequestPage() {
  const { id } = useParams()
  const [search] = useSearchParams()
  const auth = useAuth()
  useEffect(() => {
    if (search.get('embedded') !== '1') return
    function close(event: KeyboardEvent) { if (event.key === 'Escape') window.parent.postMessage({ type: 'tea-request-close' }, window.location.origin) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [search])
  if (auth.isBootstrapping) return <p role="status">Восстанавливаем сессию…</p>
  if (auth.sessionError) return <div role="alert"><p>Не удалось проверить сессию.</p><Button onClick={() => void auth.retrySession()}>Повторить</Button></div>
  if (!auth.user) return <p>Войдите на сайте, чтобы оформить заявку. <a href={'/app/login?next=' + encodeURIComponent('/account/request/' + id)}>Войти</a></p>
  return <main className="request-page"><RequestForm itemId={id ?? ''} onSaved={(message, kind) => {
    if (search.get('embedded') === '1' && window.parent !== window) window.parent.postMessage({ type: 'tea-request-saved', message, kind }, window.location.origin)
    else window.location.assign('/app/account/' + (kind === 'tea' ? 'orders' : kind === 'space' ? 'bookings' : 'events'))
  }} onCancel={() => {
    if (search.get('embedded') === '1' && window.parent !== window) window.parent.postMessage({ type: 'tea-request-close' }, window.location.origin)
    else window.location.assign('/')
  }} /></main>
}

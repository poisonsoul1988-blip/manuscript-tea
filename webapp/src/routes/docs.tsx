import { redirectDocument } from 'react-router'
import type { Route } from './+types/docs'

export function clientLoader({ request }: Route.ClientLoaderArgs) {
  return redirectDocument(new URL('/docs/admin', request.url).href)
}

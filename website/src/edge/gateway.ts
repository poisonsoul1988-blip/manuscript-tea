type StaticService = { fetch(request: Request): Promise<Response> }

type GatewayEnvironment = {
  PUBLIC_SITE: StaticService
  PRIVATE_APP: StaticService
  API_ORIGIN: string
}

export default {
  async fetch(request: Request, env: GatewayEnvironment): Promise<Response> {
    const url = new URL(request.url)
    if (['/api', '/docs', '/openapi', '/health'].some((prefix) => url.pathname === prefix || url.pathname.startsWith(prefix + '/') || (prefix === '/openapi' && url.pathname === '/openapi.json'))) {
      try {
        return await fetch(new Request(new URL(url.pathname + url.search, env.API_ORIGIN), request), { redirect: 'manual' })
      } catch {
        return Response.json({ error: { code: 'INTERNAL_ERROR', message: 'Демо временно недоступно. Попробуйте позже.' } }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
      }
    }

    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
    const isPrivatePage = url.pathname === '/app' || url.pathname.startsWith('/app/')
    const target = new URL(request.url)
    if (isPrivatePage) target.pathname = '/index.html'
    const response = await (isPrivatePage || url.pathname.startsWith('/private-assets/') ? env.PRIVATE_APP : env.PUBLIC_SITE).fetch(new Request(target, request))
    const result = new Response(response.body, response)
    if (result.headers.get('Content-Type')?.includes('text/html')) result.headers.set('Cache-Control', 'no-cache')
    if (/^\/(assets|private-assets)\//.test(url.pathname) && result.ok) result.headers.set('Cache-Control', 'public, max-age=31536000, immutable')
    return result
  },
}

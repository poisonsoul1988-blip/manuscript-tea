import type { AuthAudience } from '@manuscript/contracts'

export function swaggerPage(audience: AuthAudience) {
  const title = audience === 'client' ? 'Клиентский API' : 'Полный административный API'
  return `<!doctype html>
<html lang="ru">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} — Манускрипт чая</title><link rel="stylesheet" href="/docs/assets/swagger-ui.css"><style>body{margin:0;background:#fafbf8;font-family:Arial,sans-serif}.docs-header{padding:24px;color:#064b38;border-bottom:1px solid #c6d3ca}.docs-header a{color:inherit}.docs-header nav{display:flex;flex-wrap:wrap;gap:20px}.docs-header h1{font-size:24px;font-weight:400}.docs-header p{font-size:14px;line-height:1.6}</style></head>
<body>
<header data-testid="swagger-header" class="docs-header"><nav data-testid="swagger-navigation"><a data-testid="swagger-home" href="/">Манускрипт чая</a><a data-testid="swagger-client-link" href="/docs/client">Клиентский API</a><a data-testid="swagger-admin-link" href="/docs/admin">Полный API</a></nav><h1 data-testid="swagger-title">${title}</h1><p data-testid="swagger-help">Документация доступна без входа. Для защищённых запросов нажмите Authorize и вставьте accessToken без префикса Bearer. Токен действует в пределах прав аккаунта и не сохраняется после обновления страницы.</p></header>
<div data-testid="swagger-${audience}-viewer" id="swagger-ui"></div>
<script src="/docs/assets/swagger-ui-bundle.js"></script>
<script>SwaggerUIBundle({url:"/openapi/${audience}.json",dom_id:"#swagger-ui",persistAuthorization:false,withCredentials:true});</script>
</body></html>`
}

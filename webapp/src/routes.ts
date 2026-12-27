import { type RouteConfig, index, layout, route } from '@react-router/dev/routes'
export default [
  index('routes/home.tsx'),
  route('login', 'routes/login.tsx'),
  route('docs', 'routes/docs.tsx'),
  route('account/request/:id', 'routes/request.tsx'),
  layout('routes/protected.tsx', [
    route('account/:page?', 'routes/account.tsx'),
    route('admin/:page?', 'routes/admin.tsx'),
  ]),
  route('*', 'routes/not-found.tsx'),
] satisfies RouteConfig


import type { AuthAudience, CookieRefreshResponse } from '@manuscript/contracts'
import { ApiRequestError } from '../platform/api'

import type { AuthApi } from './api'

type BootstrapAuthSessionOptions = {
  audience: AuthAudience
  api: Pick<AuthApi, 'clearSession' | 'refresh'>
  shouldApply: () => boolean
  setAccessToken: (accessToken: string | null) => void
}

const bootstrapRefreshPromises: Record<AuthAudience, Promise<CookieRefreshResponse> | null> = { client: null, admin: null }

export async function bootstrapAuthSession({
  api,
  audience,
  shouldApply,
  setAccessToken,
}: BootstrapAuthSessionOptions) {
  try {
    const response = await refreshBootstrapSession(api, audience)

    if (shouldApply()) {
      setAccessToken(response.accessToken)
    }
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 401) {
      if (shouldApply()) {
        await api.clearSession()
      }
      return
    }

    throw error
  }
}

function refreshBootstrapSession(api: Pick<AuthApi, 'refresh'>, audience: AuthAudience) {
  bootstrapRefreshPromises[audience] ??= api.refresh().finally(() => {
    bootstrapRefreshPromises[audience] = null
  })

  return bootstrapRefreshPromises[audience]
}

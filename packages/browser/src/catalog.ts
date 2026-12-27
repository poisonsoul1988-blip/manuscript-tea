import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { catalogListSchema, successSchema } from '@manuscript/contracts'
import { useAuth } from './auth/use-auth'
import { sessionQueryKeys } from './auth/queries'

export function useFavorites() {
  const auth = useAuth()
  const queryClient = useQueryClient()
  const queryKey = [...sessionQueryKeys.all, 'favorites', auth.user?.id]
  const query = useQuery({ queryKey, enabled: Boolean(auth.user), queryFn: ({ signal }) => auth.transport.request('/api/favorites', catalogListSchema, { signal }) })
  const mutation = useMutation({
    mutationFn: ({ id, remove }: { id: string; remove: boolean }) => auth.transport.request('/api/favorites/' + id, successSchema, { method: remove ? 'DELETE' : 'PUT' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  })
  return { ...query, toggle: mutation.mutateAsync, saving: mutation.isPending, contains: (id: string) => Boolean(query.data?.items.some((item) => item.id === id)) }
}

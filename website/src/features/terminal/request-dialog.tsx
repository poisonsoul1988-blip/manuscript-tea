import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@manuscript/browser'
import { requestMessageSchema, type CatalogItem } from '@manuscript/contracts'
import { toast } from 'sonner'

export function CatalogRequestDialog({ item, onClose }: { item: CatalogItem | null; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!item) return
    function receive(event: MessageEvent<unknown>) {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return
      if (typeof event.data === 'object' && event.data !== null && 'type' in event.data && event.data.type === 'tea-request-close') { onClose(); return }
      const parsed = requestMessageSchema.safeParse(event.data)
      if (!parsed.success) return
      onClose()
      toast.success(parsed.data.message)
      void queryClient.invalidateQueries({ queryKey: ['catalog'] })
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [item, onClose, queryClient])
  return <Dialog open={Boolean(item)} onOpenChange={(open) => { if (!open) onClose() }}><DialogContent className="catalog-request-dialog"><DialogTitle>{item?.kind === 'tea' ? 'Добавить в заказ' : item?.kind === 'space' ? 'Забронировать пространство' : 'Участвовать в мероприятии'}</DialogTitle><DialogDescription>Выберите параметры и проверьте итоговую сумму.</DialogDescription>{item && <iframe ref={frame} data-testid="catalog-request-frame" title={'Оформление: ' + item.name} src={'/app/account/request/' + item.id + '?embedded=1'} />}<a className="request-fallback" href={'/app/account/request/' + item?.id}>Открыть форму отдельной страницей</a></DialogContent></Dialog>
}

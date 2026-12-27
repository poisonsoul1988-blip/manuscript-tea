import { useId, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { useAuth } from '../auth/use-auth'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip'

export function FutureAction({ testId, children, onClick, disabled = false }: { testId: string; children: string; onClick?: () => void; disabled?: boolean }) {
  const { user, isBootstrapping } = useAuth()
  const [open, setOpen] = useState(false)
  const descriptionId = useId()
  if (user) return <button data-testid={testId} type="button" className="future-action" disabled={disabled} onClick={onClick}>{children}<ArrowUpRight size={18} aria-hidden="true" /></button>
  return <TooltipProvider><Tooltip open={open} onOpenChange={setOpen}><TooltipTrigger data-testid={testId} render={<span data-testid={testId} role="button" tabIndex={0} className="future-action" aria-disabled="true" aria-describedby={open ? descriptionId : undefined} onMouseEnter={() => setOpen(true)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onClick={() => setOpen(true)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setOpen(true) } }} />} >{children}<ArrowUpRight size={18} aria-hidden="true" /></TooltipTrigger><TooltipContent data-testid={testId + '-tooltip'} id={descriptionId} role="tooltip">{isBootstrapping ? 'Восстанавливаем сессию…' : 'Необходимо зарегистрироваться или авторизоваться'}</TooltipContent></Tooltip></TooltipProvider>
}

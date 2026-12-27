import { useId, useState, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { loginRequestSchema, registerRequestSchema } from '@manuscript/contracts'
import { toast } from 'sonner'
import { useAuth } from '../auth/use-auth'
import { userErrorMessage } from '../platform/api'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog'

export type AuthMode = 'login' | 'register'

export function PasswordField({ testId, label, value, onChange, onBlur, error, showRequirements = false, autoComplete = 'new-password' }: { testId: string; label: string; value: string; onChange: (value: string) => void; onBlur?: () => void; error?: string; showRequirements?: boolean; autoComplete?: 'current-password' | 'new-password' }) {
  const [visible, setVisible] = useState(false)
  const id = useId()
  return <div data-testid={testId + '-field'} className="auth-field">
    <label data-testid={testId + '-label'} htmlFor={id}>{label}</label>
    <div data-testid={testId + '-control'} className="auth-password"><Input data-testid={testId} id={id} type={visible ? 'text' : 'password'} value={value} onChange={(event) => onChange(event.target.value)} onBlur={onBlur} autoComplete={autoComplete} required maxLength={128} aria-invalid={Boolean(error)} aria-describedby={[showRequirements ? id + '-hint' : '', error ? id + '-error' : ''].filter(Boolean).join(' ') || undefined} /><button data-testid={testId + '-toggle'} type="button" className="auth-eye" aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={19} /> : <Eye size={19} />}</button></div>
    {showRequirements && <small data-testid={testId + '-hint'} id={id + '-hint'}>От 8 до 128 символов: латиница, минимум одна заглавная буква, цифра и специальный знак, например !, @, #, $, % или &amp;. Без пробелов.</small>}
    {error && <p data-testid={testId + '-error'} id={id + '-error'} className="form-error">{error}</p>}
  </div>
}

export function AuthForm({ mode, onSuccess, onCancel, onModeChange }: { mode: AuthMode; onSuccess: () => void; onCancel?: () => void; onModeChange?: (mode: AuthMode) => void }) {
  const auth = useAuth()
  const id = useId()
  const [values, setValues] = useState({ nickname: '', email: '', telegram: '', password: '', confirm: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [touched, setTouched] = useState<string[]>([])
  const registration = mode === 'register'
  const validation = registration ? registerRequestSchema.safeParse(values) : loginRequestSchema.safeParse(values)
  const valid = validation.success && (!registration || values.password === values.confirm)
  const update = (field: keyof typeof values, value: string) => setValues((current) => ({ ...current, [field]: value }))

  const touch = (field: keyof typeof values) => setTouched((current) => [...current, field])
  const fieldError = (field: keyof typeof values) => !validation.success && touched.includes(field) ? validation.error.issues.find((issue) => issue.path[0] === field)?.message ?? '' : ''

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!valid || busy) return
    setBusy(true)
    setError('')
    try {
      if (registration) await auth.register(registerRequestSchema.parse(values))
      else await auth.login(loginRequestSchema.parse(values))
      toast.success(registration ? 'Вы успешно зарегистрированы и авторизованы!' : 'Вы успешно авторизованы!')
      onSuccess()
    } catch (failure) { setError(userErrorMessage(failure, 'Не удалось выполнить вход. Проверьте соединение и попробуйте ещё раз')) }
    finally { setBusy(false) }
  }

  return <form data-testid={'auth-' + mode} className="auth-form" onSubmit={submit} noValidate>
    <div data-testid="auth-form-auth-field" className="auth-field"><label data-testid="auth-form-label" htmlFor={id + '-nickname'}>Никнейм</label><Input data-testid={'auth-' + mode + '-nickname'} id={id + '-nickname'} name="nickname" autoComplete="username" maxLength={15} required value={values.nickname} onChange={(event) => update('nickname', event.target.value)} onBlur={() => touch('nickname')} aria-invalid={Boolean(fieldError('nickname'))} aria-describedby={id + '-nickname-help ' + id + '-nickname-error'} /><small data-testid="auth-form-small" id={id + '-nickname-help'}>Латиница, цифры и знаки, без пробелов. До 15 символов, минимум одна буква. Например: tea_master. Регистр имеет значение.</small>{fieldError('nickname') && <p data-testid={'auth-' + mode + '-nickname-error'} id={id + '-nickname-error'} className="form-error">{fieldError('nickname')}</p>}</div>
    {registration && <><div data-testid="auth-form-auth-field-2" className="auth-field"><label data-testid="auth-form-label-2" htmlFor={id + '-email'}>Электронная почта</label><Input data-testid={'auth-' + mode + '-email'} id={id + '-email'} type="email" autoComplete="email" required value={values.email} onChange={(event) => update('email', event.target.value)} onBlur={() => touch('email')} aria-invalid={Boolean(fieldError('email'))} aria-describedby={fieldError('email') ? id + '-email-error' : undefined} />{fieldError('email') && <p data-testid="auth-register-email-error" id={id + '-email-error'} className="form-error">{fieldError('email')}</p>}</div><div data-testid="auth-form-auth-field-3" className="auth-field"><label data-testid="auth-form-label-3" htmlFor={id + '-telegram'}>Telegram <span data-testid="auth-form-optional" className="optional">необязательно</span></label><Input data-testid={'auth-' + mode + '-telegram'} id={id + '-telegram'} placeholder="@username" autoComplete="off" value={values.telegram} onChange={(event) => update('telegram', event.target.value)} onBlur={() => touch('telegram')} aria-invalid={Boolean(fieldError('telegram'))} aria-describedby={fieldError('telegram') ? id + '-telegram-error' : undefined} />{fieldError('telegram') && <p data-testid="auth-register-telegram-error" id={id + '-telegram-error'} className="form-error">{fieldError('telegram')}</p>}</div></>}
    <PasswordField testId={'auth-' + mode + '-password'} label="Пароль" value={values.password} onChange={(value) => update('password', value)} onBlur={() => touch('password')} error={fieldError('password')} showRequirements={registration} autoComplete={registration ? 'new-password' : 'current-password'} />
    {registration && <PasswordField testId="auth-register-confirm" label="Подтвердить пароль" value={values.confirm} onChange={(value) => update('confirm', value)} error={values.confirm && values.password !== values.confirm ? 'Пароли не совпадают' : undefined} />}
    {error && <p data-testid={'auth-' + mode + '-error'} role="alert" className="form-error">{error}</p>}
    <div data-testid="auth-form-auth-buttons" className="auth-buttons"><Button data-testid={'auth-' + mode + '-submit'} type="submit" disabled={!valid || busy}>{busy ? 'Подождите…' : 'Подтвердить'}</Button>{onCancel && <Button data-testid={'auth-' + mode + '-cancel'} type="button" variant="outline" onClick={onCancel}>Отмена</Button>}</div>
    {onModeChange && <button data-testid={'auth-' + mode + '-switch-mode'} className="auth-switch" type="button" onClick={() => onModeChange(registration ? 'login' : 'register')}>{registration ? 'Уже есть аккаунт? Авторизоваться' : 'Нет аккаунта? Зарегистрироваться'}</button>}
  </form>
}

export function AuthDialog({ mode, onChange, onSuccess }: { mode: AuthMode | null; onChange: (mode: AuthMode | null) => void; onSuccess?: () => void }) {
  return <Dialog open={mode !== null} onOpenChange={(open) => { if (!open) onChange(null) }}><DialogContent data-testid={'auth-' + mode + '-dialog'} className="auth-dialog"><DialogTitle data-testid={'auth-' + mode + '-dialog-title'}>{mode === 'register' ? 'Знакомство с чаем начинается здесь' : 'С возвращением'}</DialogTitle><DialogDescription data-testid={'auth-' + mode + '-dialog-description'}>{mode === 'register' ? 'Создайте свой аккаунт в «Манускрипте чая».' : 'Войдите в своё чайное пространство.'}</DialogDescription>{mode && <AuthForm key={mode} mode={mode} onCancel={() => onChange(null)} onModeChange={onChange} onSuccess={() => { onChange(null); onSuccess?.() }} />}</DialogContent></Dialog>
}

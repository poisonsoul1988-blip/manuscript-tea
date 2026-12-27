import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  adminPasswordSchema,
  adminUserCreateSchema,
  adminUserInputSchema,
  adminUserListSchema,
  meResponseSchema,
  successSchema,
  type UserDto,
  type UserRole,
} from '@manuscript/contracts'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Input,
  PasswordField,
  sessionQueryKeys,
  useAuth,
  userErrorMessage,
} from '@manuscript/browser'
import { Plus, Pencil, KeyRound, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Typography } from '@/components/typography'

const roles: Record<UserRole, string> = {
  user: 'Клиент',
  support: 'Саппорт',
  master: 'Мастер',
}
export function UserManagement() {
  const auth = useAuth()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [editor, setEditor] = useState<UserDto | 'new' | null>(null)
  const [passwordUser, setPasswordUser] = useState<UserDto | null>(null)
  const queryKey = [...sessionQueryKeys.all, 'admin-users', auth.user?.id]
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) =>
      auth.transport.request('/api/admin/users', adminUserListSchema, {
        signal,
      }),
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey })
  return (
    <section data-testid="admin-users-section">
      <div
        data-testid="admin-users-management-toolbar"
        className="management-toolbar"
      >
        <div
          data-testid="admin-users-management-search"
          className="management-search"
        >
          <Search size={17} />
          <Input
            data-testid="admin-users-search"
            aria-label="Поиск пользователей"
            placeholder="Никнейм или почта"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <Button
          data-testid="admin-user-create"
          onClick={() => setEditor('new')}
        >
          <Plus size={16} />
          Создать пользователя
        </Button>
      </div>
      {query.isPending ? (
        <div
          data-testid="admin-users-loading"
          className="workspace-empty"
          role="status"
        >
          Загружаем пользователей…
        </div>
      ) : query.isError ? (
        <div
          data-testid="admin-users-error"
          className="workspace-empty"
          role="alert"
        >
          <Typography data-testid="admin-users-typography">
            {userErrorMessage(query.error)}
          </Typography>
          <Button
            data-testid="admin-users-retry"
            onClick={() => void query.refetch()}
          >
            Повторить
          </Button>
        </div>
      ) : (
        <div data-testid="admin-users-user-list" className="user-list">
          {query.data.items
            .filter((user) =>
              (user.nickname + ' ' + user.email)
                .toLowerCase()
                .includes(search.toLowerCase()),
            )
            .map((user) => (
              <article
                data-testid={'admin-user-' + user.id}
                className="user-row"
                key={user.id}
              >
                <div
                  data-testid={'admin-user-' + user.id + '-user-avatar'}
                  className="user-avatar"
                >
                  {(user.nickname ?? '?').slice(0, 1)}
                </div>
                <div
                  data-testid={'admin-user-' + user.id + '-user-main'}
                  className="user-main"
                >
                  <Typography
                    data-testid={'admin-user-' + user.id + '-nickname'}
                    variant="bodySmMedium"
                  >
                    {user.nickname ?? 'Никнейм не задан'}
                  </Typography>
                  <Typography
                    data-testid={'admin-user-' + user.id + '-email'}
                    variant="bodyXs"
                    tone="muted"
                  >
                    {user.email}
                  </Typography>
                  {user.telegram && (
                    <Typography
                      data-testid={'admin-user-' + user.id + '-telegram'}
                      variant="bodyXs"
                      tone="muted"
                    >
                      {user.telegram}
                    </Typography>
                  )}
                </div>
                <span
                  data-testid={'admin-user-' + user.id + '-role-label'}
                  className="role-label"
                >
                  {roles[user.role]}
                </span>
                <div
                  data-testid={'admin-user-' + user.id + '-row-actions'}
                  className="row-actions"
                >
                  <Button
                    data-testid={'admin-user-' + user.id + '-edit'}
                    variant="ghost"
                    size="icon"
                    aria-label={'Редактировать ' + user.nickname}
                    disabled={
                      auth.user?.role === 'support' && user.role === 'master'
                    }
                    onClick={() => setEditor(user)}
                  >
                    <Pencil size={17} />
                  </Button>
                  <Button
                    data-testid={'admin-user-' + user.id + '-password'}
                    variant="ghost"
                    size="icon"
                    aria-label={'Сменить пароль ' + user.nickname}
                    disabled={
                      auth.user?.role === 'support' && user.role === 'master'
                    }
                    onClick={() => setPasswordUser(user)}
                  >
                    <KeyRound size={17} />
                  </Button>
                </div>
              </article>
            ))}
          {query.data.items.length === 0 && (
            <div
              data-testid="admin-users-workspace-empty"
              className="workspace-empty"
            >
              Пользователей пока нет
            </div>
          )}
        </div>
      )}
      <Dialog
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open) setEditor(null)
        }}
      >
        <DialogContent
          data-testid="admin-user-dialog"
          className="management-dialog"
        >
          <DialogTitle data-testid="admin-users-dialog-title">
            {editor === 'new'
              ? 'Новый пользователь'
              : 'Редактировать пользователя'}
          </DialogTitle>
          <DialogDescription data-testid="admin-users-dialog-description">
            Изменения никнейма, почты или роли завершат сессии пользователя.
          </DialogDescription>
          {editor && (
            <UserForm
              key={editor === 'new' ? 'new' : editor.id}
              user={editor === 'new' ? null : editor}
              onCancel={() => setEditor(null)}
              onSaved={async () => {
                setEditor(null)
                await refresh()
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={passwordUser !== null}
        onOpenChange={(open) => {
          if (!open) setPasswordUser(null)
        }}
      >
        <DialogContent
          data-testid="admin-user-password-dialog"
          className="management-dialog"
        >
          <DialogTitle data-testid="admin-users-dialog-title-2">
            Сменить пароль
          </DialogTitle>
          <DialogDescription data-testid="admin-users-dialog-description-2">
            Для {passwordUser?.nickname}. Все прежние сессии будут завершены.
          </DialogDescription>
          {passwordUser && (
            <AdminPassword
              key={passwordUser.id}
              user={passwordUser}
              onSaved={() => {
                setPasswordUser(null)
                toast.success('Пароль изменён')
              }}
              onCancel={() => setPasswordUser(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}

function UserForm({
  user,
  onSaved,
  onCancel,
}: {
  user: UserDto | null
  onSaved: () => Promise<void>
  onCancel: () => void
}) {
  const auth = useAuth()
  const [form, setForm] = useState({
    nickname: user?.nickname ?? '',
    email: user?.email ?? '',
    telegram: user?.telegram ?? '',
    role: user?.role ?? ('user' as UserRole),
    password: '',
  })
  const schema = user ? adminUserInputSchema : adminUserCreateSchema
  const mutation = useMutation({
    mutationFn: () =>
      auth.transport.request(
        '/api/admin/users' + (user ? '/' + user.id : ''),
        meResponseSchema,
        { method: user ? 'PUT' : 'POST', body: schema.parse(form) },
      ),
    onSuccess: async () => {
      toast.success('Пользователь сохранён')
      await onSaved()
    },
  })
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!mutation.isPending && schema.safeParse(form).success) mutation.mutate()
  }
  return (
    <form
      data-testid="admin-user-form"
      className="admin-form"
      onSubmit={submit}
    >
      <label data-testid="admin-user-label">
        Никнейм
        <Input
          data-testid="admin-user-nickname"
          required
          maxLength={15}
          value={form.nickname}
          onChange={(event) =>
            setForm((current) => ({ ...current, nickname: event.target.value }))
          }
        />
      </label>
      <small data-testid="admin-user-small">
        Латиница, цифры и знаки, без пробелов. До 15 символов, минимум одна
        буква. Регистр имеет значение.
      </small>
      <label data-testid="admin-user-label-2">
        Электронная почта
        <Input
          data-testid="admin-user-email"
          required
          type="email"
          value={form.email}
          onChange={(event) =>
            setForm((current) => ({ ...current, email: event.target.value }))
          }
        />
      </label>
      <label data-testid="admin-user-label-3">
        Telegram
        <Input
          data-testid="admin-user-telegram"
          value={form.telegram}
          onChange={(event) =>
            setForm((current) => ({ ...current, telegram: event.target.value }))
          }
          placeholder="@username"
        />
      </label>
      <label data-testid="admin-user-label-4">
        Роль
        <select
          data-testid="admin-user-role"
          value={form.role}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              role: event.target.value as UserRole,
            }))
          }
        >
          {Object.entries(roles)
            .filter(
              ([role]) => role !== 'master' || auth.user?.role === 'master',
            )
            .map(([role, label]) => (
              <option
                data-testid={'admin-user-role-' + role}
                key={role}
                value={role}
              >
                {label}
              </option>
            ))}
        </select>
      </label>
      {!user && (
        <>
          <PasswordField
            testId="admin-user-password"
            showRequirements
            label="Пароль"
            value={form.password}
            onChange={(password) =>
              setForm((current) => ({ ...current, password }))
            }
          />
        </>
      )}
      {mutation.isError && (
        <p data-testid="admin-user-error" className="form-error" role="alert">
          {userErrorMessage(mutation.error)}
        </p>
      )}
      <div data-testid="admin-user-form-buttons" className="form-buttons">
        <Button
          data-testid="admin-user-submit"
          type="submit"
          disabled={mutation.isPending || !schema.safeParse(form).success}
        >
          {mutation.isPending ? 'Сохраняем…' : 'Сохранить'}
        </Button>
        <Button
          data-testid="admin-user-cancel"
          type="button"
          variant="outline"
          onClick={onCancel}
        >
          Отмена
        </Button>
      </div>
    </form>
  )
}

function AdminPassword({
  user,
  onSaved,
  onCancel,
}: {
  user: UserDto
  onSaved: () => void
  onCancel: () => void
}) {
  const auth = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const mutation = useMutation({
    mutationFn: () =>
      auth.transport.request(
        '/api/admin/users/' + user.id + '/password',
        successSchema,
        { method: 'POST', body: adminPasswordSchema.parse({ password }) },
      ),
    onSuccess: onSaved,
  })
  return (
    <form
      data-testid="admin-user-password-form"
      className="admin-form"
      onSubmit={(event) => {
        event.preventDefault()
        if (
          !mutation.isPending &&
          password === confirm &&
          adminPasswordSchema.safeParse({ password }).success
        )
          mutation.mutate()
      }}
    >
      <PasswordField
        testId="admin-user-password-new"
        showRequirements
        label="Новый пароль"
        value={password}
        onChange={setPassword}
      />
      <PasswordField
        testId="admin-user-password-confirm"
        label="Подтвердите пароль"
        value={confirm}
        onChange={setConfirm}
      />
      {mutation.isError && (
        <p
          data-testid="admin-user-password-error"
          className="form-error"
          role="alert"
        >
          {userErrorMessage(mutation.error)}
        </p>
      )}
      <div
        data-testid="admin-user-password-form-buttons"
        className="form-buttons"
      >
        <Button
          data-testid="admin-user-password-submit"
          type="submit"
          disabled={
            mutation.isPending ||
            password !== confirm ||
            !adminPasswordSchema.safeParse({ password }).success
          }
        >
          Сменить пароль
        </Button>
        <Button
          data-testid="admin-user-password-cancel"
          type="button"
          variant="outline"
          onClick={onCancel}
        >
          Отмена
        </Button>
      </div>
    </form>
  )
}

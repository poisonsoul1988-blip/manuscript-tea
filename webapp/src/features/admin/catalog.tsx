import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  catalogInputSchema,
  catalogListSchema,
  catalogResponseSchema,
  photoResponseSchema,
  type CatalogInput,
  type CatalogItem,
  type CatalogKind,
} from '@manuscript/contracts'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Input,
  sessionQueryKeys,
  useAuth,
  userErrorMessage,
} from '@manuscript/browser'
import { Plus, Pencil, ImagePlus } from 'lucide-react'
import { toast } from 'sonner'
import { Typography } from '@/components/typography'

export function CatalogManagement({ kind }: { kind: CatalogKind }) {
  const auth = useAuth()
  const queryClient = useQueryClient()
  const [editor, setEditor] = useState<CatalogItem | 'new' | null>(null)
  const queryKey = [
    ...sessionQueryKeys.all,
    'admin-catalog',
    auth.user?.id,
    kind,
  ]
  const query = useQuery({
    queryKey,
    refetchInterval: 15_000,
    queryFn: ({ signal }) =>
      auth.transport.request(
        '/api/admin/catalog?kind=' + kind,
        catalogListSchema,
        { signal },
      ),
  })
  return (
    <section data-testid="admin-catalog-section">
      <div
        data-testid="admin-catalog-management-toolbar"
        className="management-toolbar"
      >
        <Typography
          data-testid="admin-catalog-typography"
          variant="bodySm"
          tone="muted"
        >
          Цены в USD ·{' '}
          {kind === 'event'
            ? 'Время Берлина'
            : kind === 'tea'
              ? 'Количество в граммах'
              : 'Тарифы за час и день'}
        </Typography>
        <Button
          data-testid="admin-catalog-create"
          onClick={() => setEditor('new')}
        >
          <Plus size={16} />
          {kind === 'tea'
            ? 'Добавить чай'
            : kind === 'space'
              ? 'Добавить пространство'
              : 'Добавить мероприятие'}
        </Button>
      </div>
      {query.isPending ? (
        <div
          data-testid="admin-catalog-loading"
          className="workspace-empty"
          role="status"
        >
          Загружаем каталог…
        </div>
      ) : query.isError ? (
        <div
          data-testid="admin-catalog-error"
          className="workspace-empty"
          role="alert"
        >
          <Typography data-testid="admin-catalog-typography-2">
            {userErrorMessage(query.error)}
          </Typography>
          <Button
            data-testid="admin-catalog-retry"
            onClick={() => void query.refetch()}
          >
            Повторить
          </Button>
        </div>
      ) : !query.data.items.length ? (
        <div
          data-testid="admin-catalog-workspace-empty"
          className="workspace-empty"
        >
          <Typography data-testid="admin-catalog-typography-3" variant="h3">
            Начните новую главу
          </Typography>
          <Typography data-testid="admin-catalog-typography-4" tone="muted">
            Добавьте первую карточку. Опубликованные записи появятся на сайте.
          </Typography>
        </div>
      ) : (
        <div
          data-testid="admin-catalog-admin-catalog"
          className="admin-catalog"
        >
          {query.data.items.map((item) => (
            <article
              data-testid={'admin-catalog-' + kind + '-' + item.id}
              className="admin-catalog-row"
              key={item.id}
            >
              <div
                data-testid={
                  'admin-catalog-' + kind + '-' + item.id + '-admin-record-copy'
                }
                className="admin-record-copy"
              >
                <span
                  data-testid={
                    'admin-catalog-' + kind + '-' + item.id + '-span'
                  }
                  className={
                    'publication-status ' + (item.published ? 'published' : '')
                  }
                >
                  {item.published ? 'Опубликовано' : 'Черновик / архив'}
                </span>
                <Typography
                  data-testid={
                    'admin-catalog-' + kind + '-' + item.id + '-typography'
                  }
                  variant="h3"
                >
                  {item.name}
                </Typography>
                <Typography
                  data-testid={
                    'admin-catalog-' + kind + '-' + item.id + '-typography-2'
                  }
                  variant="bodySm"
                  tone="muted"
                >
                  {item.description}
                </Typography>
                {kind === 'tea' && (
                  <Typography
                    data-testid={
                      'admin-catalog-' + kind + '-' + item.id + '-typography-3'
                    }
                    variant="bodyXs"
                  >
                    {item.pricePerGram} USD / г ·{' '}
                    {item.quantityGrams === null
                      ? 'Количество не задано'
                      : item.quantityGrams + ' г'}
                  </Typography>
                )}
                {kind === 'space' && (
                  <Typography
                    data-testid={
                      'admin-catalog-' + kind + '-' + item.id + '-typography-4'
                    }
                    variant="bodyXs"
                  >
                    {item.pricePerHour} USD / час · {item.pricePerDay} USD /
                    день
                  </Typography>
                )}
                {kind === 'event' && (
                  <Typography
                    data-testid={
                      'admin-catalog-' + kind + '-' + item.id + '-typography-5'
                    }
                    variant="bodyXs"
                  >
                    {item.localStart?.replace('T', ' ')} · Берлин · лимит{' '}
                    {item.capacity} ·{' '}
                    {item.participationPrice === null
                      ? 'Стоимость уточняется'
                      : item.participationPrice + ' USD'}
                  </Typography>
                )}
              </div>
              <Button
                data-testid={'admin-catalog-' + kind + '-' + item.id + '-edit'}
                variant="outline"
                onClick={() => setEditor(item)}
              >
                <Pencil size={15} />
                Редактировать
              </Button>
            </article>
          ))}
        </div>
      )}
      <Dialog
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open) setEditor(null)
        }}
      >
        <DialogContent
          data-testid="admin-catalog-dialog"
          className="management-dialog catalog-editor"
        >
          <DialogTitle data-testid="admin-catalog-dialog-title">
            {editor === 'new' ? 'Новая карточка' : 'Редактировать карточку'}
          </DialogTitle>
          <DialogDescription data-testid="admin-catalog-dialog-description">
            Заполните данные и включите публикацию, чтобы карточка появилась на
            сайте.
          </DialogDescription>
          {editor && (
            <CatalogForm
              key={editor === 'new' ? 'new' : editor.id}
              kind={kind}
              item={editor === 'new' ? null : editor}
              onCancel={() => setEditor(null)}
              onSaved={async () => {
                setEditor(null)
                await queryClient.invalidateQueries({ queryKey })
                await queryClient.invalidateQueries({ queryKey: ['catalog'] })
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}

function CatalogForm({
  kind,
  item,
  onSaved,
  onCancel,
}: {
  kind: CatalogKind
  item: CatalogItem | null
  onSaved: () => Promise<void>
  onCancel: () => void
}) {
  const auth = useAuth()
  const [form, setForm] = useState<CatalogInput>({
    kind,
    name: item?.name ?? '',
    description: item?.description ?? '',
    photoId: item?.photoId ?? null,
    published: item?.published ?? false,
    pricePerGram: item?.pricePerGram ?? null,
    quantityGrams: item?.quantityGrams ?? null,
    pricePerHour: item?.pricePerHour ?? null,
    pricePerDay: item?.pricePerDay ?? null,
    participationPrice: item?.participationPrice ?? null,
    localStart: item?.localStart ?? null,
    capacity: item?.capacity ?? (kind === 'event' ? 1 : null),
  })
  const { authorization } = auth
  const [previewAttempt, setPreviewAttempt] = useState(0)
  const [preview, setPreview] = useState<{
    photoId: string
    attempt: number
    url?: string
    error?: string
  } | null>(null)
  const currentPreview =
    preview?.photoId === form.photoId && preview.attempt === previewAttempt
      ? preview
      : null
  const [photoError, setPhotoError] = useState('')
  const [uploading, setUploading] = useState(false)
  const mutation = useMutation({
    mutationFn: () =>
      auth.transport.request(
        '/api/admin/catalog' + (item ? '/' + item.id : ''),
        catalogResponseSchema,
        { method: item ? 'PUT' : 'POST', body: catalogInputSchema.parse(form) },
      ),
    onSuccess: async () => {
      toast.success('Карточка сохранена')
      await onSaved()
    },
  })
  useEffect(() => {
    const photoId = form.photoId
    if (!photoId) return
    const controller = new AbortController()
    let url: string | null = null
    void authorization()
      .then((token) =>
        fetch('/api/admin/photos/' + photoId, {
          headers: { Authorization: token },
          signal: controller.signal,
        }),
      )
      .then(async (response) => {
        if (!response.ok) throw new Error('Photo preview request failed')
        const blob = await response.blob()
        if (controller.signal.aborted) return
        url = URL.createObjectURL(blob)
        setPreview({ photoId, attempt: previewAttempt, url })
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setPreview({
            photoId,
            attempt: previewAttempt,
            error: 'Не удалось открыть фотографию. Попробуйте ещё раз.',
          })
      })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [authorization, form.photoId, previewAttempt])
  async function upload(file?: File) {
    if (!file) return
    setUploading(true)
    setPhotoError('')
    const body = new FormData()
    body.set('file', file)
    try {
      const result = await auth.transport.request(
        '/api/admin/photos',
        photoResponseSchema,
        { method: 'POST', body },
      )
      setForm((current) => ({ ...current, photoId: result.id }))
    } catch (error) {
      setPhotoError(userErrorMessage(error, 'Не удалось загрузить фото'))
    } finally {
      setUploading(false)
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (
      !uploading &&
      !mutation.isPending &&
      catalogInputSchema.safeParse(form).success
    )
      mutation.mutate()
  }
  const price = (
    key: 'pricePerGram' | 'pricePerHour' | 'pricePerDay' | 'participationPrice',
    label: string,
  ) => (
    <label data-testid={'admin-catalog-' + key + '-field'}>
      {label}
      <Input
        data-testid={'admin-catalog-' + key}
        required={form.published && key !== 'participationPrice'}
        type="number"
        min="0"
        step="0.0001"
        value={form[key] ?? ''}
        onChange={(event) =>
          setForm((current) => ({
            ...current,
            [key]: event.target.value || null,
          }))
        }
      />
    </label>
  )
  return (
    <form
      data-testid="admin-catalog-form"
      className="admin-form"
      onSubmit={submit}
    >
      <label data-testid="admin-catalog-label-2">
        Название
        <Input
          data-testid="admin-catalog-name"
          required
          maxLength={160}
          value={form.name}
          onChange={(event) =>
            setForm((current) => ({ ...current, name: event.target.value }))
          }
        />
      </label>
      <label data-testid="admin-catalog-label-3">
        Описание
        <textarea
          data-testid="admin-catalog-description"
          required
          maxLength={5000}
          rows={4}
          value={form.description}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              description: event.target.value,
            }))
          }
        />
      </label>
      <div data-testid="admin-catalog-photo-upload" className="photo-upload">
        {currentPreview?.url && !currentPreview.error ? (
          <img
            data-testid="admin-catalog-photo-preview"
            src={currentPreview.url}
            alt="Фотография карточки"
            onError={() =>
              setPreview({
                photoId: currentPreview.photoId,
                attempt: previewAttempt,
                error:
                  'Не удалось показать фотографию. Попробуйте загрузить её снова.',
              })
            }
          />
        ) : (
          <ImagePlus size={32} strokeWidth={1} />
        )}
        {form.photoId && !currentPreview && (
          <p data-testid="admin-catalog-preview-loading" role="status">
            Открываем фотографию…
          </p>
        )}
        {currentPreview?.error && (
          <div data-testid="admin-catalog-preview-error" role="alert">
            <p data-testid="admin-catalog-preview-error-message">
              {currentPreview.error}
            </p>
            <Button
              data-testid="admin-catalog-preview-retry"
              type="button"
              variant="outline"
              onClick={() => setPreviewAttempt((attempt) => attempt + 1)}
            >
              Повторить загрузку фотографии
            </Button>
          </div>
        )}
        <label data-testid="admin-catalog-label-4">
          {uploading
            ? 'Загружаем…'
            : form.photoId
              ? 'Заменить фотографию'
              : 'Загрузить фотографию'}
          <input
            data-testid="admin-catalog-photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={uploading || mutation.isPending}
            onChange={(event) => void upload(event.target.files?.[0])}
          />
        </label>
        <small data-testid="admin-catalog-small">
          JPEG, PNG или WebP · до 5 МБ
        </small>
        {photoError && (
          <p
            data-testid="admin-catalog-photo-error"
            className="form-error"
            role="alert"
          >
            {photoError}
          </p>
        )}
      </div>
      <div data-testid="admin-catalog-form-grid" className="form-grid">
        {kind === 'tea' ? (
          <>
            {price('pricePerGram', 'Цена за грамм, USD')}
            <label data-testid="admin-catalog-label-5">
              Количество, г
              <Input
                data-testid="admin-catalog-quantityGrams"
                type="number"
                min="0"
                step="1"
                value={form.quantityGrams ?? ''}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    quantityGrams:
                      event.target.value === ''
                        ? null
                        : Number(event.target.value),
                  }))
                }
              />
            </label>
          </>
        ) : kind === 'space' ? (
          <>
            {price('pricePerHour', 'Цена за час, USD')}
            {price('pricePerDay', 'Цена за день, USD')}
          </>
        ) : (
          <>
            {price('participationPrice', 'Цена участия, USD')}
            <label data-testid="admin-catalog-label-6">
              Лимит мест
              <Input
                data-testid="admin-catalog-capacity"
                type="number"
                min="1"
                step="1"
                required
                value={form.capacity ?? ''}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    capacity:
                      event.target.value === ''
                        ? null
                        : Number(event.target.value),
                  }))
                }
              />
            </label>
            <label data-testid="admin-catalog-form-wide" className="form-wide">
              Дата и время начала · Берлин
              <Input
                data-testid="admin-catalog-localStart"
                type="datetime-local"
                required
                value={form.localStart ?? ''}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    localStart: event.target.value || null,
                  }))
                }
              />
              <small data-testid="admin-catalog-small-2">
                Часовой пояс Europe/Berlin
              </small>
            </label>
          </>
        )}
      </div>
      <label
        data-testid="admin-catalog-checkbox-label"
        className="checkbox-label"
      >
        <input
          data-testid="admin-catalog-published"
          type="checkbox"
          checked={form.published}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              published: event.target.checked,
            }))
          }
        />
        Опубликовать на сайте
      </label>
      <small data-testid="admin-catalog-small-3">
        Снимите отметку, чтобы скрыть карточку без удаления данных.
      </small>
      {mutation.isError && (
        <p
          data-testid="admin-catalog-save-error"
          className="form-error"
          role="alert"
        >
          {userErrorMessage(mutation.error)}
        </p>
      )}
      <div data-testid="admin-catalog-form-buttons" className="form-buttons">
        <Button
          data-testid="admin-catalog-submit"
          type="submit"
          disabled={
            uploading ||
            mutation.isPending ||
            !catalogInputSchema.safeParse(form).success
          }
        >
          {mutation.isPending ? 'Сохраняем…' : 'Сохранить карточку'}
        </Button>
        <Button
          data-testid="admin-catalog-cancel"
          variant="outline"
          type="button"
          onClick={onCancel}
        >
          Отмена
        </Button>
      </div>
    </form>
  )
}

import { useState } from 'react'
import { Heart } from 'lucide-react'
import type { CatalogItem } from '@manuscript/contracts'
import { FutureAction } from './future-action'
import { TeaBranch } from './tea-branch'

export function CatalogCard({
  item,
  favorite = false,
  saving = false,
  onFavorite,
  onAction,
}: {
  item: CatalogItem
  favorite?: boolean
  saving?: boolean
  onFavorite?: () => void
  onAction?: () => void
}) {
  const testId = 'catalog-' + item.kind + '-' + item.id
  const [imageError, setImageError] = useState(false)
  const price =
    item.kind === 'tea'
      ? item.pricePerGram
      : item.kind === 'space'
        ? item.pricePerHour
        : item.participationPrice
  const number =
    price === null
      ? 'Уточняется'
      : new Intl.NumberFormat('ru-RU', {
          style: 'currency',
          currency: 'USD',
          maximumFractionDigits: 4,
        }).format(Number(price ?? 0))
  return (
    <article
      data-testid={testId}
      className={'catalog-card catalog-card-' + item.kind}
    >
      <div data-testid={testId + '-catalog-photo'} className="catalog-photo">
        {item.photoUrl && !imageError ? (
          <img
            data-testid={testId + '-image'}
            crossOrigin="anonymous"
            src={(import.meta.env?.VITE_API_URL ?? '') + item.photoUrl}
            alt={item.name}
            loading="lazy"
            onError={() => setImageError(true)}
          />
        ) : (
          <div
            data-testid={testId + '-catalog-photo-placeholder'}
            className="catalog-photo-placeholder"
          >
            <TeaBranch />
            <span data-testid={testId + '-image-placeholder-text'}>
              Фотография скоро появится
            </span>
          </div>
        )}
      </div>
      <div data-testid={testId + '-catalog-copy'} className="catalog-copy">
        <span data-testid={testId + '-eyebrow'} className="eyebrow">
          {item.kind === 'tea'
            ? 'Чайная коллекция'
            : item.kind === 'space'
              ? 'Место для вашего ритуала'
              : 'Встречаемся за чаем'}
        </span>
        <h2 data-testid={testId + '-title'}>{item.name}</h2>
        <p data-testid={testId + '-description'}>{item.description}</p>
        {item.startsAt && (
          <p data-testid={testId + '-event-date'} className="event-date">
            <time data-testid={testId + '-date'} dateTime={item.startsAt}>
              {new Intl.DateTimeFormat('ru-RU', {
                timeZone: 'Europe/Berlin',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              }).format(new Date(item.startsAt))}
            </time>
            <span data-testid={testId + '-timezone'}>Время Берлина</span>
          </p>
        )}
      </div>
      <div
        data-testid={testId + '-catalog-actions'}
        className="catalog-actions"
      >
        {item.kind === 'tea' && onFavorite && (
          <button
            data-testid={testId + '-favorite'}
            type="button"
            className="favorite-button"
            disabled={saving}
            aria-label={
              favorite ? 'Удалить из избранного' : 'Добавить в избранное'
            }
            aria-pressed={favorite}
            onClick={onFavorite}
          >
            <Heart size={22} fill={favorite ? 'currentColor' : 'none'} />
          </button>
        )}
        <div data-testid={testId + '-price'} className="catalog-price">
          {number}
          <span data-testid={testId + '-price-unit'}>
            {item.kind === 'tea'
              ? 'за грамм'
              : item.kind === 'space'
                ? 'за час'
                : 'за участие'}
          </span>
        </div>
        {item.kind === 'space' && (
          <p data-testid={testId + '-catalog-day'} className="catalog-day">
            {new Intl.NumberFormat('ru-RU', {
              style: 'currency',
              currency: 'USD',
            }).format(Number(item.pricePerDay))}{' '}
            / день
          </p>
        )}
        {item.kind === 'tea' && <p className="catalog-day">{item.quantityGrams === null ? 'Наличие уточняется' : 'В наличии: ' + item.quantityGrams + ' г'}</p>}
        {item.kind === 'event' && <p className="catalog-day">Свободных мест: {item.availablePlaces ?? item.capacity ?? 'уточняется'}</p>}
        <FutureAction testId={testId + '-action'} disabled={price === null || (item.kind === 'tea' ? item.quantityGrams === null || item.quantityGrams < 10 : item.kind === 'event' ? (item.availablePlaces ?? item.capacity ?? 0) < 1 : false)} onClick={onAction ?? (() => window.location.assign('/app/account/request/' + item.id))}>
          {item.kind === 'tea'
            ? 'Добавить в заказ'
            : item.kind === 'space'
              ? 'Забронировать'
              : 'Участвовать'}
        </FutureAction>
      </div>
    </article>
  )
}

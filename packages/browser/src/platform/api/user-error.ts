import type { ApiErrorCode } from '@manuscript/contracts'
import { ApiRequestError } from './http-client'

const messages: Record<ApiErrorCode, string> = {
  RESOURCE_UNAVAILABLE: 'Выбранное количество или время уже недоступно. Обновите данные и выберите другой вариант.',
  REQUEST_STATE: 'Заявка уже обработана. Обновите список заявок.',
  PRICE_CHANGED: 'Цена изменилась. Проверьте новую сумму перед подтверждением.',
  INVALID_EVENT_TIME: 'Укажите другое время Берлина: выбранное время отсутствует или повторяется при переводе часов.',
  LAST_MASTER_REQUIRED: 'В системе должен остаться хотя бы один мастер. Сначала назначьте другого мастера.',
  BAD_REQUEST: 'Не удалось обработать запрос. Проверьте данные и попробуйте снова.',
  UNAUTHORIZED: 'Проверьте никнейм и пароль или войдите снова.',
  FORBIDDEN: 'У вас нет прав на это действие.',
  NOT_FOUND: 'Запрашиваемые данные не найдены.',
  CONFLICT: 'Не удалось сохранить изменения. Данные уже используются или были изменены.',
  VALIDATION_ERROR: 'Проверьте заполненные поля и попробуйте снова.',
  PAYLOAD_TOO_LARGE: 'Файл или запрос слишком большой. Попробуйте уменьшить размер.',
  RATE_LIMITED: 'Слишком много попыток. Подождите и попробуйте снова.',
  AUTH_PASSWORD_RESET_INVALID: 'Ссылка для смены пароля недействительна или устарела.',
  UPLOAD_NOT_COMPLETED: 'Загрузка ещё не завершена. Подождите и попробуйте снова.',
  UPLOAD_REJECTED: 'Не удалось принять файл. Проверьте его формат и размер.',
  UPLOAD_EXPIRED: 'Время загрузки истекло. Выберите файл ещё раз.',
  INTERNAL_ERROR: 'Сервис временно недоступен. Попробуйте позже.',
}

export function userErrorMessage(error: unknown, fallback = 'Не удалось выполнить действие. Проверьте соединение и попробуйте снова.') {
  return error instanceof ApiRequestError ? messages[error.status >= 500 ? 'INTERNAL_ERROR' : error.code] : fallback
}

import { ru } from 'date-fns/locale/ru'
import { Calendar } from '@/components/ui/calendar'

export default function BookingCalendar(props: {
  selected: Date | undefined
  onSelect: (date: Date | undefined) => void
  month: Date
  onMonthChange: (month: Date) => void
  disabled: (date: Date) => boolean
}) {
  return <Calendar mode="single" locale={ru} showOutsideDays={false} {...props} />
}

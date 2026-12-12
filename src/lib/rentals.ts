import { getLanguage } from './language'
import type { Reservation } from './apiStore'
const dayMs = 86_400_000

export function today() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

// Parse date-only values as UTC solely for calendar arithmetic, avoiding DST drift.
export function calendarDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN
  const time = Date.parse(`${value}T00:00:00Z`)
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) return NaN
  return time / dayMs
}

export function rentalDays(start: string, end: string) {
  const count = calendarDay(end) - calendarDay(start) + 1
  return Number.isFinite(count) && count > 0 ? count : 0
}

export function validateDates(start: string, end: string) {
  if (!Number.isFinite(calendarDay(start)) || !Number.isFinite(calendarDay(end))) return 'Choose valid start and end dates.'
  if (calendarDay(start) < calendarDay(today())) return 'The start date cannot be in the past.'
  if (calendarDay(end) < calendarDay(start)) return 'The end date must be on or after the start date.'
  if (rentalDays(start, end) > 365) return 'Choose a rental period of 365 days or less.'
  return ''
}

export function overlaps(rentals: Reservation[], equipmentId: string, start: string, end: string, exceptId?: string) {
  return rentals.some((rental) => rental.id !== exceptId && rental.equipmentId === equipmentId
    && ['Approved', 'Confirmed', 'Active'].includes(rental.status)
    && calendarDay(start) <= calendarDay(rental.endDate) && calendarDay(end) >= calendarDay(rental.startDate))
}

export function rentalReference(id: string) {
  return "AE-" + id.toUpperCase()
}

export function money(amount: number) {
  return new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(amount)
}

export function dateLabel(value: string) {
  return new Intl.DateTimeFormat(getLanguage() === 'fil' ? 'fil-PH' : 'en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`))
}

export function shortRentalReference(id: string) {
  return id.length > 8 ? 'AE-…' + id.slice(-8).toUpperCase() : rentalReference(id)
}

import type { Rental, RentalEvent, RentalStatus } from '../types'
import { calendarDay, today } from './rentals'

export const rentalStatuses: RentalStatus[] = ['Pending', 'Approved', 'Confirmed', 'Active', 'Completed', 'Rejected', 'Cancelled']
export function historyForRental(rental: Rental): RentalEvent[] {
  if (rental.history?.length) return rental.history
  return [{ id: `${rental.id}:created`, status: 'Pending', actor: 'Farmer', at: rental.createdAt }, ...(rental.status === 'Pending' ? [] : [{ id: `${rental.id}:imported`, status: rental.status, actor: 'Imported record' as const, note: 'Earlier status changes were not recorded.' }])]
}
export function isRentalEvent(value: unknown): value is RentalEvent {
  if (!value || typeof value !== 'object') return false
  const e = value as RentalEvent
  return typeof e.id === 'string' && rentalStatuses.includes(e.status) && ['Farmer', 'Admin', 'Imported record'].includes(e.actor) && (e.at === undefined || (typeof e.at === 'string' && Number.isFinite(Date.parse(e.at)))) && [e.reason, e.note].every(text => text === undefined || (typeof text === 'string' && text.length <= 600))
}
export function rentalDueState(rental: Rental, date = today()) {
  if (rental.status !== 'Active') return null
  const days = calendarDay(rental.endDate) - calendarDay(date)
  return days < 0 ? 'Overdue' : days === 0 ? 'Due today' : days === 1 ? 'Due tomorrow' : null
}

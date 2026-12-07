import type { DeliveryDetails, Equipment, FarmerInformation, PickupMethod } from '../types'
import type { Reservation } from './apiStore'
import { validateFarmer } from './profileStore'
import { calendarDay, overlaps, validateDates } from './rentals'

export interface RequestDates { startDate: string; endDate: string; pickup: PickupMethod; farmer?: FarmerInformation; delivery?: DeliveryDetails; notes?: string }

export function validateRequestDetails(dates: RequestDates) {
  if (!dates.farmer) return 'Complete your farmer profile before requesting equipment.'
  const profileError = validateFarmer(dates.farmer)
  if (profileError) return profileError
  if (dates.pickup === 'Owner delivery' && (!dates.delivery?.address.trim() || !['Morning (8 AM–12 PM)', 'Afternoon (1–5 PM)', 'Flexible'].includes(dates.delivery.preferredTime))) return 'Enter a delivery address and choose a preferred delivery time.'
  return ''
}

export function endForDuration(start: string, days: number) {
  const day = calendarDay(start)
  if (!Number.isFinite(day) || !Number.isInteger(days) || days < 1) return ''
  return new Date((day + days - 1) * 86400000).toISOString().slice(0, 10)
}

export function checkAvailability(item: Equipment, dates: RequestDates, rentals: Reservation[]) {
  const invalid = validateDates(dates.startDate, dates.endDate)
  if (invalid) return invalid
  if (!item.available) return 'This equipment is currently unavailable. Choose another listing.'
  if (overlaps(rentals, item.id, dates.startDate, dates.endDate)) return 'These dates are already reserved. Choose another date range.'
  return ''
}

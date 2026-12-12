import type { DeliveryDetails, Equipment, FarmerInformation, PickupMethod } from '../types'
import type { Reservation } from './apiStore'
import { validateFarmer } from './profileStore'
import { overlaps, validateDates } from './rentals'

export interface RequestDates {
  startDate: string
  endDate: string
  pickup: PickupMethod
  profileCompletion?: Partial<Omit<FarmerInformation, 'contact'>>
  delivery?: Pick<DeliveryDetails, 'landmark' | 'preferredTime'> & { address?: string }
  notes?: string
}

export function validateRequestDetails(dates: RequestDates, farmer: FarmerInformation) {
  const profileError = validateFarmer(farmer)
  if (profileError) return profileError
  if (dates.pickup === "Owner delivery" && !(dates.delivery?.address ?? farmer.farmLocation).trim()) return "Enter a delivery address."
  return ""
}

export function checkAvailability(item: Equipment, dates: RequestDates, rentals: Reservation[]) {
  const invalid = validateDates(dates.startDate, dates.endDate)
  if (invalid) return invalid
  if (!item.available) return 'This equipment is currently unavailable. Choose another listing.'
  if (overlaps(rentals, item.id, dates.startDate, dates.endDate)) return 'These dates are already reserved. Choose another date range.'
  return ''
}

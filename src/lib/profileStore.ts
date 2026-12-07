import type { FarmerInformation } from '../types'
import { mutate, useServerState } from './apiStore'
const blank: FarmerInformation = { name: '', contact: '', barangay: '', farmLocation: '' }
export function validateFarmer(value: FarmerInformation) {
  if (!value.name.trim() || !value.barangay.trim() || !value.farmLocation.trim()) return 'Complete your name, barangay, and farm location.'
  if (!/^(09\d{9}|\+639\d{9})$/.test(value.contact.replace(/[\s-]/g, ''))) return 'Enter a valid Philippine mobile number.'
  return ''
}
export function useProfileStore() { const state = useServerState(); return { data: state.profile ?? blank, warning: '' } }
export async function saveFarmerProfile(value: FarmerInformation) { return (await mutate('/profile', 'PUT', value)).error }

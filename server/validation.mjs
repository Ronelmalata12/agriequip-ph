// Server-side validation is authoritative; the browser also validates for quick feedback.
export class AppError extends Error {
  constructor(message, status = 422) { super(message); this.status = status }
}
export function required(value, label, max = 600) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new AppError(`Enter a valid ${label} (up to ${max} characters).`)
  return value.trim()
}
export function optional(value, max = 600) {
  if (value === undefined) return ''
  if (typeof value !== 'string' || value.length > max) throw new AppError(`Keep notes within ${max} characters.`)
  return value.trim()
}
export function mobile(value) {
  const clean = required(value, 'Philippine mobile number', 20).replace(/[\s-]/g, '').replace(/^\+63/, '0')
  if (!/^09\d{9}$/.test(clean)) throw new AppError('Enter a valid Philippine mobile number.')
  return clean
}
export function profile(value = {}) {
  return { name: required(value.name, 'full name', 100), contact: mobile(value.contact), barangay: required(value.barangay, 'barangay', 100), farmLocation: required(value.farmLocation, 'farm location', 250) }
}
export function today() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()) }
function day(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new AppError('Choose valid rental dates.')
  const time = Date.parse(`${value}T00:00:00Z`)
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) throw new AppError('Choose valid rental dates.')
  return time / 86400000
}
export function days(start, end) {
  const count = day(end) - day(start) + 1
  if (start < today()) throw new AppError('The start date cannot be in the past.')
  if (count < 1) throw new AppError('The end date must be on or after the start date.')
  if (count > 365) throw new AppError('Choose a rental period of 365 days or less.')
  return count
}
export function inspection(value, pickup) {
  const check = value ?? {}
  const result = { receivedBy: required(check.receivedBy, 'received-by name', 100), accessories: required(check.accessories, 'accessories', 400), condition: check.condition, accessoriesStatus: check.accessoriesStatus, inspectionConfirmed: check.inspectionConfirmed === true, safetyBriefing: check.safetyBriefing === true, notes: optional(check.notes) }
  if (!['Good', 'Worn', 'Damaged'].includes(result.condition) || !['All accounted for', 'Missing items'].includes(result.accessoriesStatus)) throw new AppError('Choose valid condition and accessories statuses.')
  if (!result.inspectionConfirmed || (pickup && !result.safetyBriefing)) throw new AppError('Confirm the inspection and required handover checks.')
  if ((result.condition === 'Damaged' || result.accessoriesStatus === 'Missing items') && !result.notes) throw new AppError('Add notes explaining the damage or missing accessories.')
  return { ...result, at: new Date().toISOString() }
}

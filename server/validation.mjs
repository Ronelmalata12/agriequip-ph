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
export function equipmentAccessories(snapshot, equipment) {
  const recorded = equipment.accessories ?? snapshot?.accessories
  if (typeof recorded === 'string') return recorded.trim()
  // Older listings kept inclusions alongside specifications. Ignore explicit exclusions.
  return (snapshot?.specs ?? equipment.specs ?? []).filter(spec =>
    !/\b(?:not included|excluded)\b/i.test(spec) && /\b(?:included|attachment)\b/i.test(spec),
  ).join('\n')
}
export function inspection(value, { pickup, farmerName, administrator, administratorId, accessories, at }) {
  const check = value ?? {}
  if (!['Good', 'Worn', 'Damaged', 'Major damage'].includes(check.condition)) throw new AppError('Choose an equipment condition.')
  if (pickup && check.condition === 'Major damage') throw new AppError('Resolve major damage and inspect the equipment again before release.')
  if (check.inspectionConfirmed !== true || (pickup && check.safetyBriefing !== true)) throw new AppError('Confirm the inspection and required handover checks.')

  const notes = optional(check.notes)
  if (['Damaged', 'Major damage'].includes(check.condition) && !notes) throw new AppError('Describe the equipment damage before continuing.')
  const accessoriesStatus = accessories ? check.accessoriesStatus : undefined
  if (accessories && !['All accounted for', 'Missing items', 'Damaged items'].includes(accessoriesStatus)) throw new AppError('Choose an accessories status.')
  const accessoryIssue = accessoriesStatus === 'Missing items' || accessoriesStatus === 'Damaged items'
  // Older clients used the general notes field for accessory issues.
  const accessoryNotes = accessoryIssue ? optional(check.accessoryNotes ?? (typeof check.accessories === 'string' ? check.notes : undefined)) : undefined
  if (accessoryIssue && !accessoryNotes) throw new AppError('Describe the missing or damaged accessories.')

  const correction = check.farmerNameOverride ?? (pickup ? check.receivedBy : undefined)
  const actualFarmer = required(correction ?? farmerName, pickup ? 'received-by name' : 'returned-by name', 100)
  return {
    at, condition: check.condition, accessories, accessoriesStatus, accessoryNotes, notes,
    registeredFarmerName: farmerName, inspectedBy: administrator, administratorId,
    receivedBy: pickup ? actualFarmer : administrator,
    ...(pickup ? { releasedBy: administrator } : { returnedBy: actualFarmer }),
    inspectionConfirmed: true, safetyBriefing: pickup,
  }
}

import { t } from '../lib/language'
import { useState } from 'react'
import type { FormEvent } from 'react'
import type { DeliveryDetails, Equipment, FarmerInformation, PickupMethod } from '../types'
import { dateLabel, money, rentalDays, today, validateDates } from '../lib/rentals'
import type { Reservation } from '../lib/apiStore'
import { checkAvailability, validateRequestDetails } from '../lib/workflow'
import type { RequestDates } from '../lib/workflow'
import { Icon } from './Icon'

const profileFields = [
  { field: 'name', label: 'Full name', max: 100 },
  { field: 'barangay', label: 'Barangay', max: 100 },
  { field: 'farmLocation', label: 'Farm location', max: 250 },
] as const

export function RentalForm({ item, rentals, farmer, farmerAccountId, onEditProfile, onSubmit }: { item: Equipment; rentals: Reservation[]; farmer: FarmerInformation; farmerAccountId: string; onEditProfile: () => void; onSubmit: (dates: RequestDates) => Promise<string> }) {
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [profileDraft, setProfileDraft] = useState<NonNullable<RequestDates['profileCompletion']>>({})
  const [differentAddress, setDifferentAddress] = useState(false)
  const [pickup, setPickup] = useState<PickupMethod>('Self pickup')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [delivery, setDelivery] = useState<Omit<DeliveryDetails, 'address'>>({ landmark: '', preferredTime: 'Flexible' })
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const days = rentalDays(startDate, endDate)
  const fee = pickup === 'Owner delivery' ? item.deliveryFee : 0
  const missingProfileFields = profileFields.filter(({ field }) => !farmer[field].trim())
  const profileCompletion = Object.fromEntries(missingProfileFields.map(({ field }) => [field, profileDraft[field] ?? '']))
  const bookingProfile = { ...farmer, ...profileCompletion }
  const dates: RequestDates = {
    startDate, endDate, pickup,
    profileCompletion: missingProfileFields.length ? profileCompletion : undefined,
    delivery: pickup === 'Owner delivery' ? { ...delivery, address: differentAddress ? deliveryAddress : undefined } : undefined,
    notes: notes.trim(),
  }
  const datesSelected = Boolean(startDate && endDate)
  const availabilityError = checkAvailability(item, dates, rentals)
  const validEstimate = datesSelected && !validateDates(startDate, endDate)
  const dateFeedback = availabilityError || (error === "These dates are already reserved. Choose another date range." || error === "This equipment is currently unavailable." || error === "You already have a request for this equipment that overlaps these dates." ? error : "")
  const reserved = rentals.filter((r) => r.equipmentId === item.id && ['Approved', 'Confirmed', 'Active'].includes(r.status))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const validation = availabilityError || validateRequestDetails(dates, bookingProfile)
    if (validation) { setError(validation); return }
    setBusy(true)
    try { setError(await onSubmit(dates)) }
    finally { setBusy(false) }
  }

  const estimate = <div className="estimate"><h3>{t("Rental estimate ")}<span>{t("Estimated prices")}</span></h3>
    <div><span>{validEstimate ? t(`${money(item.rate)} × ${days} ${days === 1 ? 'day' : 'days'}`) : t(`${money(item.rate)} per day`)}</span><strong>{validEstimate ? money(item.rate * days) : t('—')}</strong></div>
    <div><span>{pickup === 'Owner delivery' ? t('Delivery fee (once)') : t('Self pickup')}</span><strong>{money(fee)}</strong></div>
    <div className="estimate-total"><span>{t("Estimated total")}</span><strong>{validEstimate ? money(Math.round((item.rate * days + fee) * 100) / 100) : t('—')}</strong></div>
    <p className="help-text">{t("Fuel and services not listed in the equipment details are excluded. No payment will be collected.")}</p>
  </div>

  return <form onSubmit={submit} noValidate className="rental-form">
    <div className="form-intro"><span className="small-icon"><Icon name="equipment" /></span><div><h3>{item.name}</h3><p>{item.owner}</p></div></div>
    <div className="farmer-booking-grid">
      <div className="farmer-booking-fields">
        <div className="form-dates">
          <label>{t("Start date")}<input type="date" name="startDate" min={today()} value={startDate} required aria-describedby="date-help" onChange={(event) => {
            const next = event.target.value
            if (!endDate || endDate === startDate) setEndDate(next)
            setStartDate(next); setError('')
          }} /></label>
          <label>{t("End date")}<input type="date" name="endDate" min={startDate && startDate >= today() ? startDate : today()} value={endDate} required aria-describedby="date-help" onChange={(event) => { setEndDate(event.target.value); setError('') }} /></label>
        </div>
        <p id="date-help" className="help-text">{t("Both dates count. Same-day rental = 1 day.")}</p>
        {datesSelected && (dateFeedback
          ? <p className="form-error" role="alert">{t(dateFeedback)}</p>
          : <p className="availability-result" role="status"><Icon name="check" size={17} />{t("Available for your selected ")}{days} {t(days === 1 ? "day" : "days")}.</p>)}
        {reserved.length > 0 && <details className="reserved-dates">
          <summary>{t("Reserved dates")}</summary>
          {reserved.map((r) => <p key={r.id}>{dateLabel(r.startDate)} — {dateLabel(r.endDate)}</p>)}
        </details>}
        <label className="pickup-field">{t("Pickup method")}<select name="pickup" aria-label={t("Pickup method")} value={pickup} onChange={(event) => { setPickup(event.target.value as PickupMethod); setError('') }}><option value="Self pickup">{t("Self pickup")}</option><option value="Owner delivery">{t("Owner delivery")}</option></select></label>
        <p className="help-text">{pickup === 'Self pickup' ? t(`Collect from ${item.location}.`) : t('Delivery fee covers one rental within Nasugbu.')}</p>
        {pickup === 'Owner delivery' && <fieldset className="delivery-fields"><legend>{t("Delivery details")}</legend>
          {!differentAddress && <p>{t("Delivery address")}: {bookingProfile.farmLocation || t("Farm location missing")}</p>}
          <label className="check-label booking-address-option"><input type="checkbox" checked={differentAddress} onChange={event => { setDifferentAddress(event.target.checked); setError("") }} />{t("Deliver to a different address")}</label>
          {differentAddress && <label>{t("Delivery address")}<textarea rows={2} maxLength={250} required value={deliveryAddress} onChange={event => { setDeliveryAddress(event.target.value); setError("") }} placeholder={t("Complete delivery address in Nasugbu")} /></label>}
          <label>{t("Landmark (optional)")}<input maxLength={200} value={delivery.landmark} onChange={e => setDelivery({ ...delivery, landmark: e.target.value })} placeholder={t("e.g. Near the barangay hall")} /></label>
          <label>{t("Preferred delivery time")}<select aria-label={t("Preferred delivery time")} value={delivery.preferredTime} onChange={event => setDelivery({ ...delivery, preferredTime: event.target.value })}><option value="Morning (8 AM–12 PM)">{t("Morning (8 AM–12 PM)")}</option><option value="Afternoon (1–5 PM)">{t("Afternoon (1–5 PM)")}</option><option value="Flexible">{t("Flexible")}</option></select></label>
          <p className="help-text">{t("Preferred time on the rental start date. Final arrangements are coordinated with the admin.")}</p>
        </fieldset>}
        <label>{t("Rental notes (optional)")}<textarea aria-label={t("Rental notes (optional)")} rows={3} maxLength={600} value={notes} onChange={e => setNotes(e.target.value)} placeholder={t("Access instructions or other rental information")} /></label>
      </div>
      <div className="farmer-booking-review">
        <section className="rental-farmer-summary">
          <h3>{t("Farmer information")}</h3>
          <p><strong>{t("Farmer account ID")}</strong> {farmerAccountId}</p>
          <p><strong>{t("Mobile number")}</strong> {farmer.contact || t("Contact number missing")}</p>
          {profileFields.map(({ field, label, max }) => farmer[field].trim()
            ? <p key={field}><strong>{t(label)}</strong> {farmer[field]}</p>
            : <label key={field}>{t(label)}<input required maxLength={max} autoComplete={field === "name" ? "name" : field === "farmLocation" ? "street-address" : "off"} value={profileDraft[field] ?? ""}
              onChange={event => { setProfileDraft(draft => ({ ...draft, [field]: event.target.value })); setError("") }} /></label>)}
          <button type="button" className="text-button" disabled={busy} onClick={onEditProfile}>{t("Edit farmer profile")}</button>
        </section>
        {estimate}
        <p className="help-text">{t("After submitting, wait for admin approval. You can then confirm the booking in My Rentals.")}</p>
        {error && !(datesSelected && error === dateFeedback) && <p className="form-error" role="alert">{t(error)}</p>}
        <button type="submit" disabled={busy} className="button primary">{t(busy ? "Submitting request…" : "Submit request")}<Icon name="arrow" size={18} /></button>
      </div>
    </div>
  </form>
}

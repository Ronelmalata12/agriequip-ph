import { t } from '../../lib/language'
import { Icon } from '../Icon'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { saveFarmerProfile, useProfileStore } from '../../lib/profileStore'
import { LanguageSelect } from '../LanguageSelect'
import { SignOutButton } from '../auth/SignOutButton'

type ProfileProps = {
  requests: number
  active: number
  previous: number
  onViewRentals: () => void
  onContinueRental?: () => void
}

export function FarmerProfile({ requests, active, previous, onViewRentals, onContinueRental }: ProfileProps) {
  const { data: profile, warning } = useProfileStore()
  const [draft, setDraft] = useState(profile)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = await saveFarmerProfile(draft)
    setError(result); setMessage(result ? '' : 'Farmer profile saved. New requests will use these details.')
  }
  return <>
    <div className="farmer-page-title"><p>{t("YOUR FARMING COMMUNITY")}</p><h1>{t("My profile")}</h1><span>{t("Your contact and farm details for rental requests.")}</span></div>
    <div className="farmer-profile-layout">
      <div className="farmer-profile-identity">
        <section className="farmer-account-card farmer-profile-card" aria-label={t("Farmer profile")}>
          <span className="farmer-profile-avatar" aria-hidden="true">{profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase()}</span>
          <h2>{profile.name}</h2><p>{t("Farmer profile")}</p>
          <span className="farmer-profile-location"><Icon name="pin" size={16} />{t("Nasugbu, Batangas")}</span>
        </section>
      </div>
      <form className="rental-form farmer-account-card farmer-profile-form" onSubmit={save} noValidate>
        <h2>{t("Farmer information")}</h2>
        <p className="help-text">{t("Keep your contact and farm details up to date. Changes are saved to your account.")}</p>
        <div className="farmer-profile-fields">
          <label>{t("Full name")}<input autoComplete="name" maxLength={100} required value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
          <label>{t("Contact number")}<input type="tel" autoComplete="tel" inputMode="tel" placeholder={t("09123456789")} maxLength={20} required value={draft.contact} onChange={e => setDraft({ ...draft, contact: e.target.value })} /></label>
          <label>{t("Barangay")}<input maxLength={100} placeholder={t("e.g. Brgy. Wawa")} required value={draft.barangay} onChange={e => setDraft({ ...draft, barangay: e.target.value })} /></label>
          <label>{t("Farm location")}<textarea aria-label={t("Farm location")} rows={3} maxLength={250} placeholder={t("Farm address or nearby landmark in Nasugbu")} required value={draft.farmLocation} onChange={e => setDraft({ ...draft, farmLocation: e.target.value })} /></label>
        </div>
        {(error || warning) && <p className="form-error" role="alert">{t(error || warning)}</p>}
        {message && <p className="availability-result" role="status">{t(message)}</p>}
        <button className="button primary full-width" type="submit">{t("Save profile")}<Icon name="check" size={16} /></button>
        {onContinueRental && <button className="button secondary full-width" type="button" onClick={onContinueRental}>{t("Continue rental")}</button>}
      </form>
      <div className="farmer-profile-overview">
        <section className="farmer-section" aria-labelledby="profile-rentals-heading">
          <div className="farmer-section-heading"><h2 id="profile-rentals-heading">{t("Your rental overview")}</h2></div>
          <dl className="farmer-profile-stats">
            <div><dt>{t("Requests")}</dt><dd>{requests}</dd></div>
            <div><dt>{t("Active")}</dt><dd>{active}</dd></div>
            <div><dt>{t("Previous")}</dt><dd>{previous}</dd></div>
          </dl>
          <button className="button primary full-width" onClick={onViewRentals}>{t("View my rentals")}<Icon name="arrow" size={17} /></button>
        </section>
        <p className="farmer-footnote">{t("Profile details are saved to your account. Existing requests retain their submitted information.")}</p>
        <section className="farmer-account-card"><h2>{t('Account')}</h2><p>{t('Signing out ends this session. Your account and rentals remain on the server.')}</p><SignOutButton role="Farmer" /></section>
      </div>
    </div>
  </>
}

export function FarmerSettings() {
  return <>
    <div className="farmer-page-title"><p>{t("HELP & APP INFORMATION")}</p><h1>{t("Settings")}</h1><span>{t("Your app information and rental guide.")}</span></div>
    <div className="farmer-settings-grid">
      <div className="farmer-settings-controls">
        <section className="farmer-account-card"><LanguageSelect /></section>
        <details className="farmer-account-card farmer-help-details">
          <summary>{t("How to rent equipment")}</summary>
          <ol><li>{t("Browse equipment and check the details.")}</li><li>{t("Choose dates and pickup, then review the estimate.")}</li><li>{t("Submit your request and wait for admin approval.")}</li><li>{t("Confirm the booking in My Rentals.")}</li><li>{t("The admin records pickup and return.")}</li></ol>
        </details>
      </div>
      <section className="farmer-account-card" aria-labelledby="settings-demo-heading">
        <h2 id="settings-demo-heading">{t("About AgriEquip PH")}</h2>
        <dl className="farmer-account-details">
          <div><dt>{t("Current role")}</dt><dd>{t("Farmer")}</dd></div>
          <div><dt>{t("Community")}</dt><dd>{t("Nasugbu, Batangas")}</dd></div>
          <div><dt>{t("Rental storage")}</dt><dd>{t("Shared server database")}</dd></div>
        </dl>
        <p>{t("Sign in on any device to access your account. Rental updates sync automatically while connected.")}</p>
      </section>
      <section className="farmer-account-card" aria-labelledby="settings-showcase-heading">
        <h2 id="settings-showcase-heading">{t("Service information")}</h2>
        <p>{t("An administrator reviews requests from their account. Farmers confirm approved bookings in My Rentals.")}</p>
        <p>{t("Listings, prices, and availability are fictional. Identity verification, payments, email, SMS, and push notifications are not connected.")}</p>
      </section>
    </div>
  </>
}

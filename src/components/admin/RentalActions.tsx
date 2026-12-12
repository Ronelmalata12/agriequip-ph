import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Rental, RentalStatus, TransitionDetails } from '../../types'
import { t } from '../../lib/language'

export function RentalActions({ rental, onUpdate, busy, onHandover }: { busy: boolean; rental: Rental; onHandover: () => void; onUpdate: (status: RentalStatus, details?: TransitionDetails) => void }) {
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  function reject(event: FormEvent<HTMLFormElement>) { event.preventDefault(); onUpdate('Rejected', { reason, note }) }
  return <fieldset disabled={busy} className="admin-detail-actions">
    {rental.status === "Pending" && <>
      <label className="action-note">{t("Admin note (optional)")}
        <textarea aria-label={t("Admin note (optional)")} maxLength={600} rows={2} value={note} onChange={event => setNote(event.target.value)} />
      </label>
      {rejecting ? <form className="reason-form" onSubmit={reject}>
        <label>{t("Rejection reason")}<textarea aria-label={t("Rejection reason")} required maxLength={600} rows={3} value={reason} onChange={event => setReason(event.target.value)} /></label>
        <div className="admin-review-buttons">
          <button className="button secondary danger" type="submit">{t("Reject request")}</button>
          <button className="button secondary" type="button" onClick={() => setRejecting(false)}>{t("Back to review")}</button>
        </div>
      </form> : <div className="admin-review-buttons">
        <button type="button" className="button primary" onClick={() => onUpdate("Approved", { note })}>{t("Approve request")}</button>
        <button type="button" className="button secondary danger" onClick={() => setRejecting(true)}>{t("Reject request")}</button>
      </div>}
    </>}
    {rental.status === 'Approved' && <p>{t('Awaiting farmer confirmation in My Rentals.')}</p>}
    {(rental.status === 'Confirmed' || rental.status === 'Active') && <button type="button" className="button primary" onClick={onHandover}>{t(rental.status === 'Confirmed' ? 'Pickup checks' : 'Return checks')}</button>}
    {['Completed', 'Rejected', 'Cancelled'].includes(rental.status) && <p>{t('This record is retained for reference.')}</p>}
  </fieldset>
}

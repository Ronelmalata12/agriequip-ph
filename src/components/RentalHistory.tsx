import type { HandoverCheck, Rental } from '../types'
import { historyForRental, rentalDueState } from '../lib/rentalActivity'
import { t, timestampLabel } from '../lib/language'
import { StatusBadge } from './RentalList'

function CheckSummary({ title, check }: { title: string; check: HandoverCheck }) {
  return <section className="handover-summary"><h3>{t(title)}</h3><dl>
    <div><dt>{t('Recorded at')}</dt><dd>{timestampLabel(check.at)}</dd></div>
    <div><dt>{t('Received by')}</dt><dd>{check.receivedBy}</dd></div>
    {check.returnedBy && <div><dt>{t('Returned by')}</dt><dd>{check.returnedBy}</dd></div>}
    {check.releasedBy && <div><dt>{t('Released by')}</dt><dd>{check.releasedBy}</dd></div>}
    {check.inspectedBy && <div><dt>{t('Inspected by')}</dt><dd>{check.inspectedBy}</dd></div>}
    {check.registeredFarmerName && (check.returnedBy ?? check.receivedBy) !== check.registeredFarmerName &&
      <div><dt>{t('Registered farmer')}</dt><dd>{check.registeredFarmerName}</dd></div>}
    <div><dt>{t('Equipment condition')}</dt><dd>{t(check.condition)}</dd></div>
    {check.accessories && <div><dt>{t('Accessories / inclusions')}</dt><dd className="handover-accessories">{check.accessories.split('\n').map(line => t(line)).join('\n')}</dd></div>}
    {check.accessoriesStatus && <div><dt>{t('Accessories status')}</dt><dd>{t(check.accessoriesStatus)}</dd></div>}
    {check.notes && <div><dt>{t('Condition / damage notes')}</dt><dd>{check.notes}</dd></div>}
    {check.accessoryNotes && <div><dt>{t('Missing or damaged accessories')}</dt><dd>{check.accessoryNotes}</dd></div>}
  </dl></section>
}
export function RentalHistory({ rental }: { rental: Rental }) {
  const due = rentalDueState(rental)
  return <section className="rental-history"><h2>{t('Status history')}</h2>{due && <p className="overdue-note"><StatusBadge status={due} /> {t('Contact the owner or admin to arrange the return.')}</p>}<ol>{historyForRental(rental).map(event => <li key={event.id}><div><StatusBadge status={event.status} /><span>{t(event.actor)} · {event.at ? timestampLabel(event.at) : t('Not recorded')}</span></div>{event.reason && <p><strong>{t('Reason')}: </strong>{event.reason}</p>}{event.note && <p>{event.actor === 'Imported record' ? t(event.note) : event.note}</p>}</li>)}</ol>{rental.pickupCheck && <CheckSummary title="Pickup checks" check={rental.pickupCheck} />}{rental.returnCheck && <CheckSummary title="Return checks" check={rental.returnCheck} />}</section>
}

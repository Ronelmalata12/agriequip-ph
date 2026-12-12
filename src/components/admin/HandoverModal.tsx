import { useEffect, useId, useState } from 'react'
import type { FormEvent } from 'react'
import type { Equipment, HandoverDetails, HandoverSubmission, Rental } from '../../types'
import { getHandoverDetails } from '../../lib/apiStore'
import { t } from '../../lib/language'
import { dateLabel } from '../../lib/rentals'
import { Modal } from '../Modal'
import { RentalReference } from '../RentalReference'

const conditions = ['Good', 'Worn', 'Damaged', 'Major damage'] as const
const accessoryStatuses = ['All accounted for', 'Missing items', 'Damaged items'] as const

export function HandoverModal({ rental, item, busy, error, onClose, onSave }: {
  rental: Rental
  item: Equipment
  busy: boolean
  error: string
  onClose: () => void
  onSave: (check: HandoverSubmission) => Promise<void>
}) {
  const pickup = rental.status === 'Confirmed'
  const formId = useId()
  const [details, setDetails] = useState<HandoverDetails>()
  const [loadingError, setLoadingError] = useState('')
  const [validationError, setValidationError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [condition, setCondition] = useState<HandoverSubmission['condition'] | ''>('')
  const [accessoriesStatus, setAccessoriesStatus] = useState<HandoverSubmission['accessoriesStatus']>()
  const [notes, setNotes] = useState('')
  const [accessoryNotes, setAccessoryNotes] = useState('')
  const [inspected, setInspected] = useState(false)
  const [briefed, setBriefed] = useState(false)
  const [correctFarmer, setCorrectFarmer] = useState(false)
  const [farmerNameOverride, setFarmerNameOverride] = useState('')

  useEffect(() => {
    let current = true
    void getHandoverDetails(rental.id).then(result => {
      if (!current) return
      setDetails(result.details)
      setLoadingError(result.error)
    })
    return () => { current = false }
  }, [rental.id, attempt])

  const damage = condition === 'Damaged' || condition === 'Major damage'
  const accessoryIssue = accessoriesStatus === 'Missing items' || accessoriesStatus === 'Damaged items'
  const correctionRequired = correctFarmer || !!details && !details.farmer.name
  const blocked = pickup && (condition === 'Major damage' || details?.equipmentAvailable === false)
  const farmerParty = pickup ? 'Received by' : 'Returned by'

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!details || !condition || busy || blocked || !inspected || (pickup && !briefed)) return
    setValidationError('')
    if (correctionRequired && !farmerNameOverride.trim()) { setValidationError('Enter the name of the person handing over or receiving the equipment.'); return }
    if (damage && !notes.trim()) { setValidationError('Describe the equipment damage before continuing.'); return }
    if (accessoryIssue && !accessoryNotes.trim()) { setValidationError('Describe the missing or damaged accessories.'); return }
    void onSave({ condition, inspectionConfirmed: inspected, safetyBriefing: pickup ? briefed : undefined,
      farmerNameOverride: correctionRequired ? farmerNameOverride : undefined,
      accessoriesStatus: details.accessories ? accessoriesStatus : undefined,
      notes: damage ? notes : undefined, accessoryNotes: accessoryIssue ? accessoryNotes : undefined,
    })
  }

  return <Modal title={t(pickup ? 'Pickup checks' : 'Return checks')} onClose={onClose} footer={<>
    <button type="button" className="button secondary" onClick={onClose} disabled={busy}>{t('Back to review')}</button>
    <button type="submit" form={formId} className="button primary" disabled={busy || !details || blocked}>
      {t(pickup ? 'Confirm pickup' : 'Confirm return')}
    </button>
  </>}>
    {(error || validationError) && <p className="form-error" role="alert">{t(error || validationError)}</p>}
    {loadingError ? <>
      <p className="form-error" role="alert">{t(loadingError)}</p>
      <button type="button" className="button secondary" onClick={() => { setLoadingError(''); setAttempt(attempt + 1) }}>{t('Try again')}</button>
    </> : !details ? <p className="help-text" role="status">{t('Loading rental details…')}</p> :
      <form id={formId} className="handover-form" onSubmit={submit}>
        <fieldset disabled={busy}>
          <section className="handover-context" aria-label={t('Rental summary')}>
            <div className="handover-context-heading"><h3>{item.name}</h3><RentalReference id={rental.id} /></div>
            <dl className="handover-grid">
              <div><dt>{t('Rental dates')}</dt><dd>{dateLabel(rental.startDate)} – {dateLabel(rental.endDate)}</dd></div>
              <div><dt>{t('Pickup method')}</dt><dd>{t(rental.pickup)}</dd></div>
              {correctFarmer && <div><dt>{t('Registered farmer')}</dt><dd>{details.farmer.name}</dd></div>}
              <div><dt>{t('Farmer contact')}</dt><dd>{details.farmer.contact || t('Not recorded')}</dd></div>
              {pickup ? <div><dt>{t('Released by')}</dt><dd>{details.administrator}</dd></div>
                : <div><dt>{t('Received by')}</dt><dd>{details.administrator}</dd></div>}
              <div><dt>{t('Inspected by')}</dt><dd>{details.administrator}</dd></div>
              <div><dt>{t(farmerParty)}</dt><dd>{correctFarmer && farmerNameOverride.trim() ? farmerNameOverride.trim() : details.farmer.name || t('Not recorded')}</dd></div>
              {details.accessories && <div><dt>{t('Accessories / inclusions')}</dt><dd className="handover-accessories">{details.accessories.split('\n').map(line => t(line)).join('\n')}</dd></div>}
            </dl>
          </section>
          {details.farmer.name && <label className="check-label">
            <input type="checkbox" checked={correctFarmer} onChange={event => setCorrectFarmer(event.target.checked)} />
            {t(pickup ? 'Someone else is receiving the equipment' : 'Someone else is returning the equipment')}
          </label>}
          {correctionRequired && <label>{t(pickup ? 'Actual recipient' : 'Actual person returning the equipment')}
            <input maxLength={100} required value={farmerNameOverride} onChange={event => setFarmerNameOverride(event.target.value)} />
          </label>}
          <div className="handover-grid">
            <label>{t('Equipment condition')}
              <select required value={condition} onChange={event => { setCondition(event.target.value as typeof condition); setInspected(false) }}>
                <option value="">{t('Choose an equipment condition.')}</option>
                {conditions.map(value => <option key={value} value={value}>{t(value)}</option>)}
              </select>
            </label>
            {details.accessories && <label>{t('Accessories status')}
              <select required value={accessoriesStatus ?? ''} onChange={event => setAccessoriesStatus(event.target.value as HandoverSubmission['accessoriesStatus'])}>
                <option value="">{t('Choose an accessories status.')}</option>
                {accessoryStatuses.map(value => <option key={value} value={value}>{t(value)}</option>)}
              </select>
            </label>}
          </div>
          {damage && <label>{t('Condition / damage notes')}<textarea rows={2} maxLength={600} required value={notes} onChange={event => setNotes(event.target.value)} /></label>}
          {accessoryIssue && <label>{t('Missing or damaged accessories')}<textarea rows={2} maxLength={600} required value={accessoryNotes} onChange={event => setAccessoryNotes(event.target.value)} /></label>}
          {blocked && <p className="form-error" role="alert">{t(condition === 'Major damage' ? 'Resolve major damage and inspect the equipment again before release.' : 'This equipment is under maintenance. Resolve the issue before release.')}</p>}
          {!pickup && condition === 'Major damage' && <p className="help-text">{t('Completing this return will mark the equipment as under maintenance.')}</p>}
          <div className="handover-grid handover-verification">
            <label className="check-label"><input type="checkbox" required checked={inspected} onChange={event => setInspected(event.target.checked)} />{t('Equipment inspected')}</label>
            {pickup && <label className="check-label"><input type="checkbox" required checked={briefed} onChange={event => setBriefed(event.target.checked)} />{t('Safety briefing completed')}</label>}
          </div>
        </fieldset>
      </form>}
  </Modal>
}

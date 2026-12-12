import { t } from '../../lib/language'
import type { Rental } from '../../types'
import { equipmentForRental } from '../../lib/equipmentStore'
import { dateLabel, money, rentalReference } from '../../lib/rentals'
import { rentalDueState } from '../../lib/rentalActivity'
import { StatusBadge } from '../RentalList'
import { EquipmentPhoto } from '../EquipmentPhoto'
import { RentalReference } from '../RentalReference'

const columns = ['Request / equipment', 'Farmer', 'Rental dates', 'Status', 'Estimate', 'Details']

export function AdminRentalTable({ rentals, onView, filtered = false }: {
  rentals: Rental[]
  onView: (id: string) => void
  filtered?: boolean
}) {
  if (!rentals.length) return <div className="empty-state admin-empty">
    <h2>{t(filtered ? 'No matching records' : 'No rental records yet')}</h2>
    <p>{t(filtered ? 'Try a different search or status filter.' : 'Farmer rental requests will appear here.')}</p>
  </div>

  return <table className="admin-table" role="table" aria-label={t('Rental records')}>
    <thead role="rowgroup"><tr role="row">
      {columns.map(column => <th key={column} scope="col" role="columnheader">{t(column)}</th>)}
    </tr></thead>
    <tbody role="rowgroup">{rentals.map(rental => {
      const item = equipmentForRental(rental)
      const due = rentalDueState(rental)
      return <tr key={rental.id} role="row">
        <td role="cell"><div className="admin-equipment-cell">
          <div className="admin-equipment-thumbnail"><EquipmentPhoto item={item} /></div>
          <div className="admin-equipment-meta">
            <strong>{item.name}</strong>
            <p>{t(item.category)} · {item.owner}</p>
            <RentalReference id={rental.id} />
          </div>
        </div></td>
        <td role="cell">
          <span className="table-mobile-label" aria-hidden="true">{t('Farmer')}</span>
          <strong>{rental.farmer?.name || 'Ka-Farmer'}</strong>
          <p>{rental.farmer?.contact || t('Contact not recorded')}</p>
        </td>
        <td role="cell">
          <span className="table-mobile-label" aria-hidden="true">{t('Rental dates')}</span>
          {dateLabel(rental.startDate)}<p>{t('to ')}{dateLabel(rental.endDate)}</p>
        </td>
        <td role="cell">
          <span className="table-mobile-label" aria-hidden="true">{t('Status')}</span>
          <div className="rental-statuses"><StatusBadge status={rental.status} />{due && <StatusBadge status={due} />}</div>
        </td>
        <td role="cell">
          <span className="table-mobile-label" aria-hidden="true">{t('Estimate')}</span>
          <strong>{money(rental.total)}</strong><p>{t('No payment collected')}</p>
        </td>
        <td role="cell"><button className="text-button" aria-label={t('Review request {reference}').replace('{reference}', rentalReference(rental.id))} onClick={() => onView(rental.id)}>{t('Review')}</button></td>
      </tr>
    })}</tbody>
  </table>
}

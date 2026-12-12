import { useState } from 'react'
import { t } from '../lib/language'
import { rentalReference, shortRentalReference } from '../lib/rentals'
import { Icon } from './Icon'

export function RentalReference({ id }: { id: string }) {
  const reference = rentalReference(id)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')

  async function copyReference() {
    try {
      await navigator.clipboard.writeText(reference)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }

  return <span className="rental-reference" title={reference}>
    <code aria-hidden="true">{shortRentalReference(id)}</code>
    <button type="button" aria-label={t('Copy rental reference') + ' ' + reference} onClick={copyReference}>
      <Icon name={copyState === 'copied' ? 'check' : 'copy'} size={15} />
    </button>
    <span className="sr-only" role="status">{copyState === 'copied' ? t('Rental reference copied') : ''}</span>
    {copyState === 'failed' && <span className="reference-fallback" role="status">
      {t('Select the full reference to copy it.')} <code>{reference}</code>
    </span>}
  </span>
}

import { t } from '../lib/language'
import type { Equipment } from '../types'
import { money } from '../lib/rentals'
import { EquipmentArt } from './EquipmentArt'
import { EquipmentPhoto } from './EquipmentPhoto'
import { Icon } from './Icon'

type EquipmentCardProps = {
  item: Equipment
  onView: (item: Equipment) => void
  realistic?: boolean
  previewPhoto?: { src: string; alt: string; width: number; height: number }
}

export function EquipmentCard({ item, onView, realistic = false, previewPhoto }: EquipmentCardProps) {
  const name = previewPhoto ? t(item.name) : item.name
  return <article className="equipment-card">
    <div className={`equipment-picture art-${item.art}`}>
      {!previewPhoto && <span className={`availability ${item.available ? '' : 'unavailable'}`}><span />{item.available ? t('Available') : t('Unavailable')}</span>}
      {previewPhoto ? <img className="equipment-photo-subject" {...previewPhoto} loading="lazy" decoding="async" />
        : realistic ? <EquipmentPhoto item={item} /> : <EquipmentArt kind={item.art} />}
    </div>
    <div className="equipment-body">
      <p className="eyebrow muted">{t(item.category)}</p>
      <h3>{name}</h3>
      <p className="location"><Icon name="pin" size={15} />{item.location}</p>
      <div className="card-bottom">{!previewPhoto && <p><strong>{money(item.rate)}</strong><span>{t(" / day")}</span></p>}<button className="text-button" onClick={() => onView(item)} aria-label={t(`View details for ${name}`)}>{t("View details ")}<Icon name="arrow" size={17} /></button></div>
    </div>
  </article>
}

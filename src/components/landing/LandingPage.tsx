import { useEffect, useRef, useState } from 'react'
import { equipment } from '../../data/equipment'
import { t } from '../../lib/language'
import { EquipmentCard } from '../EquipmentCard'
import { Icon } from '../Icon'
import { LanguageSelect } from '../LanguageSelect'
import { Modal } from '../Modal'
import type { Equipment } from '../../types'
import '../../Landing.css'

const assets = import.meta.env.BASE_URL
const links = [
  { id: 'home', label: 'Home' },
  { id: 'about', label: 'About Us' },
  { id: 'equipment', label: 'Equipment' },
  { id: 'how-it-works', label: 'How It Works' },
]

const benefits = [
  { icon: 'equipment', title: 'Accessible Equipment', text: 'Rent the tools you need for the job, from hand tractors to irrigation pumps.' },
  { icon: 'calendar', title: 'Easy Booking', text: 'Choose rental dates, review the estimate, and track your request in one place.' },
  { icon: 'owner', title: 'Local Connections', text: 'Find equipment from nearby owners and cooperatives in Nasugbu.' },
] as const

const steps = [
  { icon: 'search', title: 'Browse Equipment', text: 'Find equipment for your task and check available dates.' },
  { icon: 'rentals', title: 'Submit Request', text: 'Select your dates and pickup method, then review the estimate and send your request.' },
  { icon: 'check', title: 'Confirm Booking', text: 'Once the admin approves your request, confirm the booking in My Rentals.' },
  { icon: 'truck', title: 'Pickup & Return', text: 'Follow the agreed pickup or delivery arrangements and return the equipment on time.' },
] as const

const photoPath = assets + 'images/landing/'
const featured = [
  { id: 'hand-tractor', file: 'hand-tractor.webp', width: 640, height: 426, alt: 'Farmer steering a hand tractor across a rice paddy' },
  { id: 'power-tiller', file: 'power-tiller.webp', width: 640, height: 480, alt: 'Compact power tiller on a tilled field' },
  { id: 'rice-harvester', file: 'rice-harvester.webp', width: 859, height: 560, alt: 'Rice combine harvester cutting rice in a field' },
].flatMap(({ id, file, width, height, alt }) => {
  const item = equipment.find(record => record.id === id)
  return item ? [{ item, photo: { src: photoPath + file, width, height, alt } }] : []
})

const photoCredits = [
  { title: 'Farmer and red hand tractor', source: 'ECLOF Philippines', url: 'https://www.eclof.com.ph/services.php' },
  { title: 'Hand tractor in a rice paddy', source: 'ABS-CBN News', url: 'https://www.abs-cbn.com/business/07/07/23/new-irrigation-methods-readied-for-onset-of-el-nio' },
  { title: 'Rotary tiller compact', source: 'Green', url: 'https://commons.wikimedia.org/wiki/File:Rotary_tiller_compact.jpg', license: 'CC BY-SA 3.0' },
  { title: 'Rice combine harvester', source: 'DA–PHilMech', url: 'https://rcef.philmech.gov.ph/?action=combineHarvester&page=harvestingandthreshing' },
  { title: 'Rice harvesting', source: 'Crisaban', url: 'https://commons.wikimedia.org/wiki/File:Rice_harvesting.jpg', license: 'CC BY-SA 3.0' },
]

function Brand() {
  return <a className="landing-brand" href="#home">
    <img src={assets + 'agriequip.svg'} width={40} height={40} alt="" />
    <span>AgriEquip <span>PH</span></span>
  </a>
}

function NavigationLinks({ onNavigate }: { onNavigate?: () => void }) {
  return links.map(({ id, label }) => <a key={id} href={'#' + id} onClick={onNavigate}>{t(label)}</a>)
}

export function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = featured.find(({ item }) => item.id === selectedId)
  const openPreview = (item: Equipment) => setSelectedId(item.id)
  const main = useRef<HTMLElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!main.current || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const observer = new IntersectionObserver(entries => {
      entries.forEach(({ target, isIntersecting }) => {
        if (!isIntersecting) return
        target.classList.add('landing-enter')
        observer.unobserve(target)
      })
    }, { threshold: 0.15 })
    main.current.querySelectorAll('[data-reveal]').forEach(section => observer.observe(section))
    return () => observer.disconnect()
  }, [])

  return <div className="landing-page">
    <a className="skip-link" href="#home">{t('Skip to main content')}</a>
    <header className="landing-header" onKeyDown={event => {
      if (event.key === 'Escape' && menuOpen) {
        setMenuOpen(false)
        menuButton.current?.focus()
      }
    }}>
      <div className="landing-wrap landing-header-inner">
        <Brand />
        <nav className="landing-desktop-nav" aria-label={t('Main navigation')}><NavigationLinks /></nav>
        <div className="landing-header-actions">
          <LanguageSelect />
          <a className="button primary landing-header-sign-in" href="/login">{t('Sign In')}</a>
          <button ref={menuButton} type="button" className="icon-button landing-menu-toggle" aria-label={t(menuOpen ? 'Close main menu' : 'Open main menu')} aria-expanded={menuOpen} aria-controls="landing-mobile-nav" onClick={() => setMenuOpen(!menuOpen)}><Icon name={menuOpen ? 'close' : 'menu'} /></button>
        </div>
      </div>
      <nav id="landing-mobile-nav" className="landing-mobile-nav" aria-label={t('Main navigation')} hidden={!menuOpen}>
        <NavigationLinks onNavigate={() => setMenuOpen(false)} />
        <a className="button primary" href="/login">{t('Sign In')}</a>
      </nav>
    </header>

    <main ref={main} className="landing-main">
      <section id="home" className="landing-wrap landing-hero" aria-labelledby="landing-title" tabIndex={-1}>
        <div className="landing-hero-copy">
          <p className="landing-place"><Icon name="pin" size={16} />Nasugbu, Batangas</p>
          <h1 id="landing-title">{t('Rent Equipment.')} <span>{t('Grow Together.')}</span></h1>
          <p className="landing-lead">{t('Find farm tools and machinery from equipment owners and cooperatives near you. Choose your dates and request a rental when you need it.')}</p>
          <div className="landing-actions">
            <a className="button primary" href="/login?mode=register">{t('Get Started')}<Icon name="arrow" size={18} /></a>
            <a className="button secondary" href="#how-it-works">{t('Learn More')}</a>
          </div>
        </div>
        <img className="landing-hero-photo"
          src={photoPath + 'farm-hand-tractor-1280.webp'}
          srcSet={photoPath + 'farm-hand-tractor-720.webp 720w, ' + photoPath + 'farm-hand-tractor-1280.webp 1280w'}
          sizes="(max-width: 700px) 92vw, (max-width: 1300px) 49vw, 610px"
          width={1280} height={853} alt={t('Farmer guiding a red hand tractor through a flooded rice field')} fetchPriority="high" />
      </section>

      <section className="landing-benefits" aria-label={t('Benefits')}>
        <div className="landing-wrap landing-benefits-grid" data-reveal>
          {benefits.map(({ icon, title, text }) => <article key={title} className="landing-benefit">
            <span className="landing-icon"><Icon name={icon} size={21} /></span>
            <div><h2>{t(title)}</h2><p>{t(text)}</p></div>
          </article>)}
        </div>
      </section>

      <section id="equipment" className="landing-equipment landing-section" aria-labelledby="landing-equipment-title" tabIndex={-1}>
        <div className="landing-wrap" data-reveal>
          <div className="landing-section-heading">
            <div><h2 id="landing-equipment-title">{t('Featured Equipment')}</h2><p>{t('Preview equipment from the sample catalog. Photos show examples of each equipment type. Sign in for current rates and availability.')}</p></div>
            <a className="button secondary" href="/login?next=equipment">{t('Browse Equipment')}<Icon name="arrow" size={17} /></a>
          </div>
          <div className="equipment-grid landing-equipment-grid">
            {featured.map(({ item, photo }) => <EquipmentCard
              key={item.id} item={item} onView={openPreview} previewPhoto={{ ...photo, alt: t(photo.alt) }} />)}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="landing-wrap landing-section landing-workflow" aria-labelledby="landing-workflow-title" tabIndex={-1}>
        <div data-reveal>
          <h2 id="landing-workflow-title">{t('How It Works')}</h2>
          <ol className="landing-steps">
            {steps.map(({ icon, title, text }) => <li key={title}>
              <span className="landing-icon"><Icon name={icon} size={22} /></span>
              <h3>{t(title)}</h3><p>{t(text)}</p>
            </li>)}
          </ol>
        </div>
      </section>

      <section id="about" className="landing-about landing-section" aria-labelledby="landing-about-title" tabIndex={-1}>
        <div className="landing-wrap landing-about-grid" data-reveal>
          <img className="landing-about-photo" src={photoPath + 'rice-harvesting-tarlac.webp'} width={720} height={540} alt={t('Farm workers gathering harvested rice in Tarlac')} loading="lazy" decoding="async" />
          <div>
            <h2 id="landing-about-title">{t('About AgriEquip PH')}</h2>
            <p>{t('AgriEquip PH helps farmers in Nasugbu, Batangas find agricultural machinery and tools they can rent for a specific job or season.')}</p>
            <p>{t('The platform is designed for farmers who need equipment and local owners and cooperatives who have equipment to rent out. Administrators review requests and coordinate pickup and return.')}</p>
          </div>
        </div>
      </section>

      <section className="landing-wrap landing-section" aria-labelledby="landing-cta-title">
        <div className="landing-cta" data-reveal>
          <div><h2 id="landing-cta-title">{t('Find equipment for your next field day')}</h2><p>{t('Explore machinery and everyday tools for your farm.')}</p></div>
          <a className="button sunshine" href="/login?next=equipment">{t('Explore Equipment')}<Icon name="arrow" size={18} /></a>
        </div>
      </section>
    </main>

    <footer className="landing-footer">
      <div className="landing-wrap">
        <div className="landing-footer-top">
          <Brand />
          <nav aria-label={t('Footer navigation')}><NavigationLinks /></nav>
          <p className="landing-place"><Icon name="pin" size={16} />Nasugbu, Batangas</p>
        </div>
        <div className="landing-footer-meta">
          <p>© {new Date().getFullYear()} AgriEquip PH</p>
          <details className="landing-photo-credits">
            <summary>{t('Photo credits')}</summary>
            <ul>{photoCredits.map(({ title, source, url, license }) => <li key={url}>
              <a href={url}>{t(title)}</a> ({source})
              {license && <> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">{license}</a></>}
            </li>)}</ul>
            <p>{t('Photos resized, converted to WebP, and cropped for display.')}</p>
          </details>
        </div>
      </div>
    </footer>

    {selected && <Modal title={t(selected.item.name)} onClose={() => setSelectedId(null)}>
      <div className="landing-preview">
        <div className="landing-preview-image"><img {...selected.photo} alt={t(selected.photo.alt)} decoding="async" /></div>
        <p className="landing-place"><Icon name="pin" size={16} />{selected.item.location}</p>
        <p>{t(selected.item.description)}</p>
        <a className="button primary" href={'/login?next=equipment&item=' + encodeURIComponent(selected.item.id)}>{t('Sign in to check availability')}<Icon name="arrow" size={17} /></a>
      </div>
    </Modal>}
  </div>
}

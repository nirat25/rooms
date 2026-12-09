import React from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { Button } from '@ui-sdk/react/button'
import './island.css'
import { GlassTabs, type GlassTabOption } from './liquid-glass/glass-tabs'
import { GlassLayer, GlassSwap } from './liquid-glass/glass-layer'
import { GlassCard } from './liquid-glass/glass-card'

type SwitcherItem = {
  value: string
  label: string
  count: number
  needsDot?: boolean
  shortcut?: string
}

type SwitcherMountOpts = {
  items: SwitcherItem[]
  value: string
  onChange: (value: string) => void
}

type ButtonMountOpts = {
  label: string
  variant: 'primary' | 'secondary' | 'quiet'
  size?: 'md' | 'sm'
  icon?: 'back' | 'forward' | 'rooms' | 'filter'
  onClick: () => void
  className?: string
  ariaLabel?: string
  disabled?: boolean
  extra?: Record<string, string | boolean | undefined>
}

const roots = new WeakMap<HTMLElement, Root>()

function getRoot(el: HTMLElement): Root {
  let r = roots.get(el)
  if (!r) {
    r = createRoot(el)
    roots.set(el, r)
  }
  return r
}

function SwitcherView({ items, value, onChange }: SwitcherMountOpts) {
  const options: GlassTabOption<string>[] = items.map((it) => ({
    value: it.value,
    'aria-label': `${it.label} (${it.count})${it.needsDot ? ', waiting on you' : ''}`,
    label: (
      <span className="lg-tab-label">
        <span>{it.label}</span>
        <span className="lg-tab-count">{it.count}</span>
      </span>
    ),
  }))

  return (
    <div className="lg-switcher-host w-full">
      <GlassTabs
        aria-label="Room views"
        value={value}
        onValueChange={onChange}
        options={options}
        size="lg"
        highlightClassName="bg-[#1b1915]"
      />
    </div>
  )
}

const glyphProps = {
  width: 16,
  height: 16,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  className: 'lg-glyph',
}

function Glyph({ name }: { name: 'back' | 'forward' | 'rooms' }) {
  if (name === 'back') return <svg {...glyphProps}><path d="M13 8H3M7 4 3 8l4 4" /></svg>
  if (name === 'forward') return <svg {...glyphProps}><path d="M3 8h10M9 4l4 4-4 4" /></svg>
  return (
    <svg {...glyphProps}>
      <rect x="2.5" y="2.5" width="9" height="6" rx="1.6" />
      <rect x="4.5" y="7.5" width="9" height="6" rx="1.6" />
    </svg>
  )
}

function ActionButtonView({ label, variant, size = 'md', icon, onClick, className = '', ariaLabel, disabled = false, extra }: ButtonMountOpts) {
  const isPrimary = variant === 'primary'
  const isQuiet = variant === 'quiet'
  const tone = isPrimary ? 'lg-btn-ink' : isQuiet ? 'lg-btn-quiet' : 'lg-btn-clear'
  return (
    <Button
      data-glass-host=""
      data-glass-tempo="quick"
      type="button"
      onClick={disabled ? undefined : onClick}
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : undefined}
      style={disabled ? { cursor: 'default' } : undefined}
      {...(extra as Record<string, string>)}
      className={`inline-flex shrink-0 ${disabled ? 'cursor-default' : 'cursor-pointer'} items-center justify-center rounded-full font-semibold whitespace-nowrap select-none outline-none focus-visible:ring-2 focus-visible:ring-[#1b1915] focus-visible:ring-offset-2 ${
        tone
      } ${size === 'sm' ? 'lg-btn-sm' : ''} ${disabled ? 'lg-btn-off' : ''} ${className}`}
    >
      <GlassLayer
        material="tinted"
        pull={true}
        optics={
          isPrimary
            ? { light: 0, shadow: 0, rimShine: 0, refraction: 0.18, dispersion: 0 }
            : isQuiet
            ? { light: 0, shadow: 0, rimShine: 0, refraction: 0.14, dispersion: 0, borderColor: '#ffffff', borderAlpha: 0.7, borderWidth: 1 }
            : { light: 0, shadow: 0, rimShine: 0, refraction: 0.18, dispersion: 0, borderColor: '#1b1915', borderAlpha: 0.24, borderWidth: 1.25 }
        }
      />
      {icon === 'back' || icon === 'rooms' ? <Glyph name={icon} /> : null}
      {icon === 'filter' ? <FilterGlyph /> : null}
      <GlassSwap>{label}</GlassSwap>
      {icon === 'forward' ? <Glyph name="forward" /> : null}
    </Button>
  )
}

function RingRimView({ active }: { active: boolean }) {
  return (
    <GlassCard
      material="clear"
      tint={active ? 0.35 : 0.45}
      blur={active ? 4 : 6}
      live={active}
      className="lg-ring-rim"
    />
  )
}

type FilterMountOpts = {
  items: { value: string; label: string; count?: number }[]
  value: string
  onChange: (value: string) => void
  size?: 'sm'
}

function FilterView({ items, value, onChange }: FilterMountOpts) {
  const options: GlassTabOption<string>[] = items.map((it) => ({
    value: it.value,
    'aria-label': it.count === undefined ? it.label : `${it.label} (${it.count})`,
    label: (
      <span className="lg-tab-label">
        <span>{it.label}</span>
        {it.count === undefined ? null : <span className="lg-tab-count">{it.count}</span>}
      </span>
    ),
  }))
  return (
    <div className="lg-filter-host">
      <GlassTabs aria-label="Filter" value={value} onValueChange={onChange} options={options} size="sm" highlightClassName="bg-[#1b1915]" />
    </div>
  )
}

type SearchToken = { id: string; label: string }
type SearchMountOpts = {
  placeholder?: string
  ariaLabel?: string
  value?: string
  tokens?: SearchToken[]
  count?: string
  onInput?: (value: string) => void
  onClear?: () => void
  onSubmit?: (value: string) => void
  onRemoveToken?: (id: string) => void
  /** A trailing glass Filter button. The page owns the popover it opens (see renderPopover). */
  filter?: { label: string; expanded: boolean; onToggle: () => void }
}

const FilterGlyph = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
    <path d="M2.5 4h11M4.5 8h7M6.5 12h3" />
  </svg>
)

function SearchView({ placeholder = 'Search', ariaLabel, value = '', tokens = [], count = '', onInput, onClear, onSubmit, onRemoveToken, filter }: SearchMountOpts) {
  const [text, setText] = React.useState(value)
  const composing = React.useRef(false)
  const input = React.useRef<HTMLInputElement>(null)
  // Follow the host's value, but never while the user is composing (IME).
  React.useEffect(() => {
    if (!composing.current) setText(value)
  }, [value])
  return (
    <form
      className="lg-search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit?.(text)
      }}
    >
      <svg className="lg-search-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden>
        <circle cx="7" cy="7" r="4.5" />
        <path d="m10.5 10.5 3 3" />
      </svg>
      {tokens.length ? (
        <span className="lg-tokens">
          {tokens.map((t) => (
            <span className="lg-tok" key={t.id}>
              <span>{t.label}</span>
              <button type="button" aria-label={`Remove filter: ${t.label}`} onClick={() => onRemoveToken?.(t.id)}>
                <svg width="9" height="9" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                  <path d="m1.5 1.5 7 7M8.5 1.5l-7 7" />
                </svg>
              </button>
            </span>
          ))}
        </span>
      ) : null}
      <input
        ref={input}
        id="msearch"
        type="search"
        className="lg-search-input"
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        value={text}
        autoComplete="off"
        onChange={(e) => {
          setText(e.target.value)
          if (!composing.current) onInput?.(e.target.value)
        }}
        onCompositionStart={() => {
          composing.current = true
        }}
        onCompositionEnd={(e) => {
          composing.current = false
          onInput?.((e.target as HTMLInputElement).value)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && text) {
            e.preventDefault()
            e.stopPropagation()
            setText('')
            onClear?.()
          }
        }}
      />
      {count ? <span className="lg-search-count" aria-live="polite">{count}</span> : null}
      {text ? (
        <button
          type="button"
          className="lg-search-clear"
          aria-label="Clear search"
          onClick={() => {
            setText('')
            onClear?.()
            input.current?.focus()
          }}
        >
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
            <path d="m1.5 1.5 7 7M8.5 1.5l-7 7" />
          </svg>
        </button>
      ) : null}
      {filter ? (
        <ActionButtonView
          label={filter.label}
          variant="quiet"
          size="sm"
          onClick={filter.onToggle}
          className="lg-filter-btn"
          extra={{ 'data-fbtn': '', 'aria-haspopup': 'dialog', 'aria-expanded': String(filter.expanded), 'aria-controls': 'fpop' }}
          icon="filter"
        />
      ) : null}
    </form>
  )
}

type PopItem = { value: string; label: string; count?: number; checked?: boolean; svg?: string; img?: string }
type PopSection = {
  id: string
  heading?: string
  layout?: 'list' | 'grid2' | 'icons' | 'suggest' | 'photos'
  role?: 'radiogroup' | 'group'
  items: PopItem[]
  /** Collapsed behind one link with this label; the link opens the choices. */
  fold?: string
}
type PopoverMountOpts = { label?: string; sections: PopSection[]; onPick: (sectionId: string, value: string) => void }

// A glass popover: the kit's card with sections of choices. The page places it; the island draws it.
function PopoverView({ label, sections, onPick }: PopoverMountOpts) {
  const [open, setOpen] = React.useState<Record<string, boolean>>({})
  const strip = React.useRef<HTMLDivElement>(null)
  // The photo strip starts with the chosen photo in view.
  React.useEffect(() => {
    const el = strip.current
    const on = el?.querySelector<HTMLElement>('[aria-checked="true"]')
    if (el && on) el.scrollLeft = Math.max(0, on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2)
  }, [])
  const choice = (sec: PopSection, it: PopItem) =>
    sec.layout === 'icons' || sec.layout === 'suggest' ? (
      <button key={it.value} type="button" role="radio" aria-checked={!!it.checked} aria-label={it.label} title={it.label} className="lg-pop-ic" onClick={() => onPick(sec.id, it.value)}>
        <svg viewBox="0 0 20 20" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden dangerouslySetInnerHTML={{ __html: it.svg ?? '' }} />
      </button>
    ) : sec.layout === 'photos' ? (
      <button key={it.value} type="button" role="radio" aria-checked={!!it.checked} aria-label={it.label} title={it.label} className="lg-pop-ph" style={{ backgroundImage: `url(${it.img})` }} onClick={() => onPick(sec.id, it.value)} />
    ) : (
      <button key={it.value} type="button" role={sec.role === 'radiogroup' ? 'radio' : undefined} aria-checked={sec.role === 'radiogroup' ? !!it.checked : undefined} className="lg-pop-opt" onClick={() => onPick(sec.id, it.value)}>
        <span>{it.label}</span>
        {it.count ? <span className="lg-pop-n">{it.count}</span> : null}
      </button>
    )
  return (
    <GlassCard material="clear" tint={0.93} blur={12} className="lg-pop rounded-[20px]" role="dialog" aria-label={label}>
      <div className="lg-pop-in">
        {sections.map((sec) => (
          <div className="lg-pop-sec" key={sec.id}>
            {sec.heading ? <h5>{sec.heading}</h5> : null}
            {sec.fold ? (
              <button type="button" className="lg-pop-fold" aria-expanded={!!open[sec.id]} onClick={() => setOpen((o) => ({ ...o, [sec.id]: !o[sec.id] }))}>
                <span>{sec.fold}</span>
                <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={open[sec.id] ? 'lg-pop-chev up' : 'lg-pop-chev'}>
                  <path d="m2.5 4.5 3.5 3.5 3.5-3.5" />
                </svg>
              </button>
            ) : null}
            {!sec.fold || open[sec.id] ? (
              <div ref={sec.layout === 'photos' ? strip : undefined} className={`lg-pop-${sec.layout ?? 'list'}`} role={sec.role ?? 'group'} aria-label={sec.heading ?? sec.fold}>
                {sec.items.map((it) => choice(sec, it))}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </GlassCard>
  )
}

type SpringyOpts = { press?: boolean; hover?: boolean; open?: boolean }

const SPRING_K = 420
const SPRING_C = 26
const STEP = 1 / 240
const MAX_DEFORM = 0.06

type Axis = { x: number; v: number; t: number }
const axis = (): Axis => ({ x: 0, v: 0, t: 0 })

// Plain-DOM spring: three scalar springs (press, hover, open kick) on a fixed step.
// One rAF loop runs only while something moves, then sleeps. Only `transform` on `el` changes.
function springy(el: HTMLElement, opts: SpringyOpts = {}): () => void {
  const { press = false, hover = false, open = false } = opts
  const mql = window.matchMedia('(prefers-reduced-motion: reduce)')
  const p = axis()
  const h = axis()
  const o = axis()
  const base = el.style.transform
  const baseOrigin = el.style.transformOrigin
  const baseWill = el.style.willChange
  let raf = 0
  let last = 0
  let acc = 0
  let pressing = false
  let downAt = 0
  let releaseTimer = 0

  const step = (a: Axis) => {
    const f = -SPRING_K * (a.x - a.t) - SPRING_C * a.v
    a.v += f * STEP
    a.x += a.v * STEP
  }
  const rest = (a: Axis) => Math.abs(a.x - a.t) < 0.0004 && Math.abs(a.v) < 0.01
  const apply = () => {
    const squash = Math.max(-MAX_DEFORM, Math.min(MAX_DEFORM, p.x * 0.05 + o.x))
    // Squash is a little wider than it is shorter, so volume feels kept.
    const sy = 1 - squash
    const sx = 1 + squash * 0.35
    const lift = h.x * 2
    el.style.transform = `${base} translate3d(0, ${(-lift).toFixed(3)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`
  }
  const settle = () => {
    p.x = p.t
    p.v = 0
    h.x = h.t
    h.v = 0
    o.x = o.t
    o.v = 0
  }
  const tick = (now: number) => {
    acc += Math.min(0.05, (now - last) / 1000)
    last = now
    while (acc >= STEP) {
      step(p)
      step(h)
      step(o)
      acc -= STEP
    }
    if (rest(p) && rest(h) && rest(o)) {
      settle()
      raf = 0
      if (p.t || h.t || o.t) {
        apply()
      } else {
        el.style.transform = base
        el.style.willChange = baseWill
      }
      return
    }
    apply()
    raf = requestAnimationFrame(tick)
  }
  const wake = () => {
    if (raf) return
    el.style.willChange = 'transform'
    last = performance.now()
    acc = 0
    raf = requestAnimationFrame(tick)
  }

  const onDown = (e: PointerEvent) => {
    if (mql.matches || (e.target as Element).closest?.('input,textarea,select')) return
    pressing = true
    downAt = performance.now()
    clearTimeout(releaseTimer)
    p.t = 1
    wake()
  }
  const release = () => {
    p.t = 0
    wake()
  }
  // A quick tap still shows the squash: hold it for at least 90 ms before the spring lets go.
  const onUp = () => {
    if (!pressing) return
    pressing = false
    const wait = 90 - (performance.now() - downAt)
    if (wait > 0) releaseTimer = window.setTimeout(release, wait)
    else release()
  }
  const onEnter = (e: PointerEvent) => {
    if (mql.matches || e.pointerType === 'touch') return
    h.t = 1
    wake()
  }
  const onLeave = () => {
    h.t = 0
    wake()
  }

  const opened = () => el.hasAttribute('open') || el.classList.contains('open')
  let wasOpen = opened()
  const observer = new MutationObserver(() => {
    const now = opened()
    if (now === wasOpen) return
    wasOpen = now
    if (mql.matches) return
    el.style.transformOrigin = '50% 0'
    // Opening starts a touch small and springs out; closing gives a small bump back.
    o.x = now ? -0.045 : 0.025
    o.v = 0
    wake()
  })

  if (press) {
    el.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }
  if (hover) {
    el.addEventListener('pointerenter', onEnter)
    el.addEventListener('pointerleave', onLeave)
  }
  if (open) observer.observe(el, { attributes: true, attributeFilter: ['open', 'class'] })
  const onMql = () => {
    if (!mql.matches) return
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    p.t = h.t = o.t = 0
    settle()
    el.style.transform = base
  }
  mql.addEventListener('change', onMql)

  return () => {
    if (raf) cancelAnimationFrame(raf)
    clearTimeout(releaseTimer)
    el.removeEventListener('pointerdown', onDown)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onUp)
    el.removeEventListener('pointerenter', onEnter)
    el.removeEventListener('pointerleave', onLeave)
    observer.disconnect()
    mql.removeEventListener('change', onMql)
    el.style.transform = base
    el.style.transformOrigin = baseOrigin
    el.style.willChange = baseWill
  }
}

declare global {
  interface Window {
    __glassIsland?: {
      ready: boolean
      kit: string
      renderSwitcher: (el: HTMLElement, opts: SwitcherMountOpts) => void
      renderButton: (el: HTMLElement, opts: ButtonMountOpts) => void
      renderRingRim: (el: HTMLElement, active: boolean) => void
      renderFilter: (el: HTMLElement, opts: FilterMountOpts) => void
      renderSearch: (el: HTMLElement, opts: SearchMountOpts) => void
      renderPopover: (el: HTMLElement, opts: PopoverMountOpts) => void
      springy: (el: HTMLElement, opts?: SpringyOpts) => () => void
      unmount: (el: HTMLElement) => void
    }
  }
}

window.__glassIsland = {
  ready: true,
  kit: 'liquid-glass-ui (React 19 + @ui-sdk/react@0.1.0-beta.13 + WebGL2)',
  renderSwitcher(el, opts) {
    getRoot(el).render(<SwitcherView {...opts} />)
  },
  renderButton(el, opts) {
    getRoot(el).render(<ActionButtonView {...opts} />)
  },
  renderRingRim(el, active) {
    getRoot(el).render(<RingRimView active={active} />)
  },
  renderFilter(el, opts) {
    getRoot(el).render(<FilterView {...opts} />)
  },
  renderSearch(el, opts) {
    getRoot(el).render(<SearchView {...opts} />)
  },
  renderPopover(el, opts) {
    getRoot(el).render(<PopoverView key={opts.label} {...opts} />)
  },
  springy,
  unmount(el) {
    const r = roots.get(el)
    if (r) {
      r.unmount()
      roots.delete(el)
    }
  },
}

window.dispatchEvent(new CustomEvent('glass-island-ready'))

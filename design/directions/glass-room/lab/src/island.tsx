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
  variant: 'primary' | 'secondary'
  onClick: () => void
  className?: string
  ariaLabel?: string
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
    'aria-label': `${it.label} (${it.count})${it.needsDot ? ', needs you' : ''}`,
    label: (
      <span className="lg-tab-label">
        <span>{it.label}</span>
        {it.needsDot ? <i className="lg-tab-dot" role="img" aria-label="Needs you" /> : null}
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

function ActionButtonView({ label, variant, onClick, className = '', ariaLabel }: ButtonMountOpts) {
  const isPrimary = variant === 'primary'
  return (
    <Button
      data-glass-host=""
      data-glass-tempo="quick"
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full font-semibold whitespace-nowrap select-none outline-none focus-visible:ring-2 focus-visible:ring-[#1b1915] focus-visible:ring-offset-2 ${
        isPrimary ? 'lg-btn-ink' : 'lg-btn-clear'
      } ${className}`}
    >
      <GlassLayer
        material="tinted"
        pull={true}
        optics={
          isPrimary
            ? { light: 0, shadow: 0, rimShine: 0, refraction: 0.18, dispersion: 0 }
            : { light: 0, shadow: 0, rimShine: 0, refraction: 0.18, dispersion: 0, borderColor: '#1b1915', borderAlpha: 0.24, borderWidth: 1.25 }
        }
      />
      <GlassSwap>{label}</GlassSwap>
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

declare global {
  interface Window {
    __glassIsland?: {
      ready: boolean
      kit: string
      renderSwitcher: (el: HTMLElement, opts: SwitcherMountOpts) => void
      renderButton: (el: HTMLElement, opts: ButtonMountOpts) => void
      renderRingRim: (el: HTMLElement, active: boolean) => void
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
  unmount(el) {
    const r = roots.get(el)
    if (r) {
      r.unmount()
      roots.delete(el)
    }
  },
}

window.dispatchEvent(new CustomEvent('glass-island-ready'))

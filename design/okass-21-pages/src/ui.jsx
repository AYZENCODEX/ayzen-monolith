import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import {
  IcCheck, IcDots, IcX, IcAlert, IcSearch, IcChevD, IcPlus,
} from './icons.jsx'

export const cx = (...a) => a.filter(Boolean).join(' ')

/* ------------------------------------------------------------------ avatar */
export function Av({ initials, tone = 'mint', size, className }) {
  return (
    <span className={cx('av', size && `av-${size}`, className)} data-t={tone === 'mint' ? undefined : tone}>
      {initials}
    </span>
  )
}

/* ------------------------------------------------------------------- badge */
export function Badge({ children, tone = 'green', dot, className }) {
  return (
    <span className={cx('badge', `badge-${tone}`, dot && 'badge-dot', className)}>{children}</span>
  )
}

export const StatusPill = ({ status }) => {
  const map = {
    Paid: 'green', Pending: 'sand', Overdue: 'red', Partial: 'sand', Approved: 'green',
    Declined: 'red', Active: 'green', Draft: 'neutral', Completed: 'green', 'In review': 'sand',
    'All present': 'green', Issue: 'red', Connected: 'green', Available: 'neutral',
  }
  return <Badge tone={map[status] || 'neutral'} dot>{status}</Badge>
}

/* ---------------------------------------------------------------- progress */
export function Progress({ value, tone, height }) {
  return (
    <div className="pbar" data-t={tone} style={height ? { height } : undefined}>
      <i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

/* -------------------------------------------------------------------- stat */
export function Stat({ label, value, unit, foot, trend, up = true, accent, icon }) {
  return (
    <div className="stat" data-accent={accent ? 'true' : undefined}>
      <div className="st-label">
        {icon}<span>{label}</span>
      </div>
      <div className="st-val num">
        {value}{unit && <small>{unit}</small>}
      </div>
      {foot && (
        <div className="st-foot">
          {trend && <span className="trend" data-up={up ? 'true' : 'false'}>{up ? '▲' : '▼'} {trend}</span>}
          <span>{foot}</span>
        </div>
      )}
    </div>
  )
}

/* --------------------------------------------------------------- page head */
export function PageHead({ eyebrow, title, sub, children }) {
  return (
    <div className="page-head">
      <div className="ph-text">
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </div>
  )
}

/* -------------------------------------------------------------------- card */
export function Card({ title, sub, actions, children, foot, className, bodyPad = true }) {
  return (
    <section className={cx('card', className)}>
      {(title || actions) && (
        <header className="card-head">
          <div>
            {title && <h3>{title}</h3>}
            {sub && <div className="ch-sub">{sub}</div>}
          </div>
          {actions && <div className="ch-actions">{actions}</div>}
        </header>
      )}
      {bodyPad ? <div className="card-body">{children}</div> : children}
      {foot && <footer className="card-foot">{foot}</footer>}
    </section>
  )
}

export function SectionTitle({ children, meta, actions }) {
  return (
    <div className="section-title">
      <h2>{children}</h2>
      {meta && <span className="st-meta">{meta}</span>}
      {actions && <span className="st-actions">{actions}</span>}
    </div>
  )
}

export function Notice({ tone, title, children }) {
  return (
    <div className="notice" data-t={tone}>
      <span style={{ marginTop: 1 }}>
        {tone === 'red' ? <IcAlert size={15} /> : tone === 'sand' ? <IcAlert size={15} /> : <IcAlert size={15} />}
      </span>
      <div>{title && <b>{title} </b>}{children}</div>
    </div>
  )
}

export function Kv({ rows }) {
  return (
    <div className="kv">
      {rows.map(([k, v]) => (
        <div className="kv-row" key={k}>
          <span className="k">{k}</span>
          <span className="v">{v}</span>
        </div>
      ))}
    </div>
  )
}

export function Empty({ icon, title, children }) {
  return (
    <div className="empty">
      <span className="em-ico">{icon || <IcSearch size={18} />}</span>
      <strong style={{ color: 'var(--ink)', fontSize: 13 }}>{title}</strong>
      {children && <span style={{ maxWidth: '42ch' }}>{children}</span>}
    </div>
  )
}

/* -------------------------------------------------------------------- tabs */
export function Tabs({ items, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((it) => (
        <button key={it} role="tab" data-on={value === it} aria-selected={value === it} onClick={() => onChange(it)}>
          {it}
        </button>
      ))}
    </div>
  )
}

/* -------------------------------------------------------------------- menu */
export function Menu({ items, label, align = 'right', onPick, trigger }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  return (
    <div className="menu-wrap" ref={ref}>
      <button
        className="dots-btn"
        aria-label={label || 'More actions'}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {trigger || <IcDots size={16} />}
      </button>
      {open && (
        <div className="menu" role="menu" style={{ [align]: 0 }}>
          {items.map((it) =>
            it === '-' ? <hr key={Math.random()} /> : it.heading ? (
              <div className="m-label" key={it.heading}>{it.heading}</div>
            ) : (
              <button
                key={it.label}
                role="menuitem"
                data-danger={it.danger ? 'true' : undefined}
                onClick={() => { setOpen(false); onPick?.(it.label) }}
              >
                {it.icon}{it.label}
              </button>
            )
          )}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ modal */
export function Modal({ open, title, sub, onClose, children, foot, wide }) {
  useEffect(() => {
    if (!open) return
    const h = (e) => e.key === 'Escape' && onClose?.()
    document.addEventListener('keydown', h)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', h); document.body.style.overflow = '' }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal" data-wide={wide ? 'true' : undefined} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <div>
            <h2>{title}</h2>
            {sub && <div className="mh-sub">{sub}</div>}
          </div>
          <button className="x-btn" onClick={onClose} aria-label="Close"><IcX size={16} /></button>
        </header>
        <div className="modal-body">{children}</div>
        {foot && <footer className="modal-foot">{foot}</footer>}
      </div>
    </div>
  )
}

export function Sheet({ open, title, sub, onClose, children, foot }) {
  if (!open) return null
  return (
    <div className="sheet" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="sheet-panel" role="dialog" aria-modal="true">
        <header className="modal-head">
          <div>
            <h2>{title}</h2>
            {sub && <div className="mh-sub">{sub}</div>}
          </div>
          <button className="x-btn" onClick={onClose} aria-label="Close"><IcX size={16} /></button>
        </header>
        <div className="modal-body" style={{ flex: 1 }}>{children}</div>
        {foot && <footer className="modal-foot">{foot}</footer>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ field */
export function Field({ label, required, hint, children }) {
  return (
    <label className="field" style={{ display: 'block' }}>
      {label && <span className="label">{label} {required && <span className="req">*</span>}</span>}
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  )
}

/* ----------------------------------------------------------------- toasts */
const ToastCtx = createContext(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastHost({ children }) {
  const [items, setItems] = useState([])
  const push = useCallback((msg, tone) => {
    const id = Math.random().toString(36).slice(2)
    setItems((v) => [...v, { id, msg, tone }])
    setTimeout(() => setItems((v) => v.filter((i) => i.id !== id)), 2600)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map((i) => (
          <div className="toast" key={i.id}>
            <span className="t-ico">{i.tone === 'warn' ? <IcAlert size={12} /> : <IcCheck size={12} />}</span>
            {i.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

/* ---------------------------------------------------------------- toolbar */
export function SearchInput({ value, onChange, placeholder }) {
  return (
    <div className="search-wrap" style={{ width: 240 }}>
      <IcSearch size={15} />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  )
}

export function AddBtn({ children, onClick }) {
  return (
    <button className="btn btn-primary" onClick={onClick}>
      <IcPlus size={15} /> {children}
    </button>
  )
}

/* ----------------------------------------------------------------- switch */
export function Switch({ checked, onChange, label, disabled }) {
  return (
    <label className={cx('switch-row', disabled && 'is-disabled')}>
      <span className={cx('switch', checked && 'on')} role="switch" aria-checked={!!checked} aria-label={label || 'toggle'}
        onClick={() => { if (!disabled) onChange && onChange(!checked) }}>
        <span className="switch-knob" />
      </span>
      {label && <span className="switch-label">{label}</span>}
    </label>
  )
}

export { IcChevD }

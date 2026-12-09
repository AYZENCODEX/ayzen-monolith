import React, { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { COACHING, BATCHES, INBOX, REQUESTS } from './data.js'
import {
  IcConsole, IcLayers, IcBook, IcWallet, IcRefresh, IcGear, IcCalendar, IcInbox as IcInboxIcon,
  IcChart, IcNote, IcList, IcCash, IcReceipt, IcCard, IcTrend, IcShield, IcKey, IcPlug, IcUsers,
  IcSearch, IcBell, IcChevL, IcChevD, IcMenu, IcX, IcPlus, IcSparkle, IcDots, IcLogout, IcUser, IcGlobe,
  IcLogo, IcArrowR,
} from './icons.jsx'
import { Av, Badge, Progress, cx } from './ui.jsx'

const unread = INBOX.filter((m) => m.unread).length
const pendingReq = REQUESTS.filter((r) => r.status === 'Pending').length

export const NAV = [
  { key: 'console', label: 'Console', icon: IcConsole, to: '/', leaf: true },
  {
    key: 'batch', label: 'Batch', icon: IcLayers, badge: String(BATCHES.length),
    children: [
      { label: 'Batches', to: '/batches', hint: 'Cards + actions' },
      { label: 'Students', to: '/students' },
      { label: 'Enrollment', to: '/enrollment' },
      { label: 'Attendance', to: '/attendance' },
      { label: 'Schedules', to: '/schedules' },
      { label: 'Inbox', to: '/inbox', badge: String(unread), tone: 'sand' },
    ],
  },
  {
    key: 'academics', label: 'Academics', icon: IcBook, badge: '3',
    children: [
      { label: 'Test Progress', to: '/tests' },
      { label: 'Notes', to: '/notes' },
      { label: 'Syllabus', to: '/syllabus', hint: 'Chapter tracker' },
    ],
  },
  {
    key: 'finance', label: 'Finance', icon: IcWallet,
    children: [
      { label: 'Payments', to: '/payments', badge: '12', tone: 'neutral' },
      { label: 'Requests', to: '/requests', badge: pendingReq ? String(pendingReq) : null, tone: 'sand' },
      { label: 'Payment Methods', to: '/payment-methods' },
      { label: 'Revenue', to: '/revenue' },
    ],
  },
  { key: 'subs', label: 'Subscriptions', icon: IcRefresh, to: '/plans', leaf: true, badge: 'Lite', tone: 'neutral' },
  {
    key: 'settings', label: 'Settings', icon: IcGear,
    children: [
      { label: 'Admin Portal', to: '/admin' },
      { label: 'Security', to: '/security' },
      { label: 'Developer Key', to: '/developer' },
      { label: 'Connector', to: '/connectors' },
    ],
  },
]

const TITLES = {
  '/': 'Console',
  '/batches': 'Batches',
  '/attendance': 'Attendance',
  '/schedules': 'Schedules',
  '/inbox': 'Inbox',
  '/tests': 'Test Progress',
  '/notes': 'Notes',
  '/syllabus': 'Syllabus',
  '/payments': 'Payments',
  '/requests': 'Requests',
  '/payment-methods': 'Payment Methods',
  '/revenue': 'Revenue',
  '/plans': 'Subscription',
  '/admin': 'Admin Portal',
  '/security': 'Security',
  '/developer': 'Developer Key',
  '/connectors': 'Connectors',
  '/enrollment': 'Enrollment',
  '/students': 'Students',
}

function crumbFor(pathname) {
  if (pathname.startsWith('/batches/')) return ['Batch', 'Batch detail']
  if (pathname.startsWith('/students/')) return ['Students', 'Student detail']
  const t = TITLES[pathname] || 'Console'
  if (pathname === '/') return ['Workspace', 'Console']
  const group = NAV.find((g) => g.children && g.children.some((c) => c.to === pathname))
  return [group ? group.label : 'Workspace', t]
}

function Group({ item, open, onToggle, collapsed, onNavigate }) {
  const loc = useLocation()
  const kids = item.children || []
  const active = kids.some((c) => loc.pathname === c.to || loc.pathname.startsWith(c.to + '/'))
  if (item.leaf) {
    return (
      <NavLink to={item.to} end className={({ isActive }) => cx('nav-item', isActive && 'on')} onClick={onNavigate} title={collapsed ? item.label : undefined}>
        <span className="ni-ico"><item.icon size={17} /></span>
        {!collapsed && (
          <>
            <span className="ni-label">{item.label}</span>
            {item.badge && <Badge tone={item.tone || 'forest'} className="ni-badge">{item.badge}</Badge>}
          </>
        )}
      </NavLink>
    )
  }
  return (
    <div className={cx('nav-group', active && 'has-active')}>
      <button className={cx('nav-item nav-head', active && 'on-parent')} onClick={() => (collapsed ? onNavigate() : onToggle())} title={collapsed ? item.label : undefined}>
        <span className="ni-ico"><item.icon size={17} /></span>
        {!collapsed && (
          <>
            <span className="ni-label">{item.label}</span>
            {item.badge && <Badge tone="neutral" className="ni-badge">{item.badge}</Badge>}
            <span className="ni-chev">{open ? <IcChevD size={14} /> : <IcChevL size={14} />}</span>
          </>
        )}
      </button>
      {open && !collapsed && (
        <div className="nav-sub">
          {kids.map((c) => (
            <NavLink
              key={c.to}
              to={c.to}
              className={({ isActive }) => cx('nav-leaf', isActive && 'on')}
              onClick={onNavigate}
            >
              <span className="nl-dot" />
              <span className="nl-label">{c.label}</span>
              {c.badge && <Badge tone={c.tone || 'sand'} className="nl-badge">{c.badge}</Badge>}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  )
}

export function Sidebar({ collapsed, setCollapsed, onNavigate, mobile }) {
  const [open, setOpen] = useState(() => ({ batch: true, academics: true, finance: true, settings: true }))
  return (
    <aside className={cx('sidebar', collapsed && 'is-collapsed', mobile && 'is-mobile')}>
      <div className="sb-brand">
        <Link to="/" className="brand" onClick={onNavigate}>
          <span className="brand-mark"><IcLogo size={19} /></span>
          {!collapsed && (
            <span className="brand-text">
              <span className="bt-row">
                Okass <Badge tone="forest" className="bt-pro">PRO</Badge>
              </span>
              <span className="bt-sub"><i className="live-dot" /> Coaching Workspace</span>
            </span>
          )}
        </Link>
        {!collapsed && !mobile && (
          <button className="collapse-btn" onClick={() => setCollapsed(true)} aria-label="Collapse sidebar" title="Collapse sidebar">
            <IcChevL size={15} />
          </button>
        )}
      </div>

      <button className={cx('sb-new', collapsed && 'is-icon')} onClick={() => onNavigate('/enrollment')}>
        <IcPlus size={16} />
        {!collapsed && <span>New enrollment</span>}
      </button>

      <nav className="sb-nav">
        {NAV.map((item) => (
          <Group
            key={item.key}
            item={item}
            collapsed={collapsed}
            open={!!open[item.key]}
            onToggle={() => setOpen((v) => ({ ...v, [item.key]: !v[item.key] }))}
            onNavigate={() => onNavigate()}
          />
        ))}
      </nav>

      <div className="sb-foot">
        {!collapsed ? (
          <div className="plan-card">
            <div className="pc-top">
              <span className="pc-ico"><IcSparkle size={15} /></span>
              <div>
                <div className="pc-t">{COACHING.plan} plan</div>
                <div className="pc-s">{COACHING.enrolled} / {COACHING.seats} students enrolled</div>
              </div>
            </div>
            <Progress value={(COACHING.enrolled / COACHING.seats) * 100} />
            <Link to="/plans" className="pc-cta" onClick={onNavigate}>Upgrade plan <IcArrowR size={13} /></Link>
          </div>
        ) : (
          <button className="rail-plan" onClick={() => onNavigate('/plans')} title="Plans"><IcSparkle size={16} /></button>
        )}
        <div className="user-row">
          <Av initials="RH" tone="dark" />
          {!collapsed && (
            <>
              <div className="ur-text">
                <div className="ur-n">{COACHING.owner}</div>
                <div className="ur-r">{COACHING.role}</div>
              </div>
              <Link to="/admin" className="dots-btn" aria-label="Account"><IcDots size={16} /></Link>
            </>
          )}
        </div>
        {collapsed && (
          <button className="rail-expand" onClick={() => setCollapsed(false)} aria-label="Expand sidebar" title="Expand">
            <IcChevD size={15} style={{ transform: 'rotate(-90deg)' }} />
          </button>
        )}
      </div>
    </aside>
  )
}

function SearchBox() {
  const [q, setQ] = useState('')
  const nav = useNavigate()
  const [focus, setFocus] = useState(false)
  const items = [
    { t: 'Console', to: '/' }, { t: 'Batches', to: '/batches' }, { t: 'Attendance marking', to: '/attendance' },
    { t: 'Schedules', to: '/schedules' }, { t: 'Inbox', to: '/inbox' }, { t: 'Syllabus', to: '/syllabus' },
    { t: 'Payments', to: '/payments' }, { t: 'Requests', to: '/requests' }, { t: 'Revenue', to: '/revenue' },
    { t: 'Enrollment form', to: '/enrollment' }, { t: 'Students', to: '/students' }, { t: 'Admin portal', to: '/admin' },
  ]
  const hits = q ? items.filter((i) => i.t.toLowerCase().includes(q.toLowerCase())).slice(0, 6) : []
  useEffect(() => {
    const h = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        document.getElementById('okass-search')?.focus()
      }
    }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [])
  return (
    <div className="search-wrap">
      <IcSearch size={16} />
      <input
        id="okass-search"
        placeholder="Search students, batches, payments…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => setFocus(true)}
        onBlur={() => setTimeout(() => setFocus(false), 140)}
        aria-label="Search workspace"
      />
      <kbd>⌘K</kbd>
      {focus && hits.length > 0 && (
        <div className="search-pop">
          {hits.map((h) => (
            <button key={h.to} onMouseDown={() => { nav(h.to); setQ('') }}>
              <IcSearch size={14} /> {h.t}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function Topbar({ onMenu }) {
  const loc = useLocation()
  const [c, t] = crumbFor(loc.pathname)
  const [bell, setBell] = useState(false)
  return (
    <header className="topbar">
      <button className="icon-btn only-mobile" onClick={onMenu} aria-label="Open navigation"><IcMenu size={19} /></button>
      <div className="crumbs">
        <span>{c}</span>
        <IcChevL size={13} style={{ transform: 'rotate(180deg)', opacity: 0.4 }} />
        <b>{t}</b>
      </div>
      <div className="tb-right">
        <SearchBox />
        <div className="bell-wrap">
          <button className="icon-btn" onClick={() => setBell((v) => !v)} aria-label="Notifications">
            <IcBell size={18} />
            <i className="bell-dot" />
          </button>
          {bell && (
            <div className="bell-pop">
              <div className="bp-head">Notifications <Badge tone="sand">{unread} new</Badge></div>
              {INBOX.slice(0, 3).map((m) => (
                <Link to="/inbox" className="bp-row" key={m.id} onClick={() => setBell(false)}>
                  <Av initials={m.initials} tone={m.tone} size="sm" />
                  <div>
                    <div className="bp-t">{m.subject}</div>
                    <div className="bp-s">{m.from} · {m.time}</div>
                  </div>
                </Link>
              ))}
              <Link className="bp-foot" to="/inbox" onClick={() => setBell(false)}>Open inbox</Link>
            </div>
          )}
        </div>
        <Link to="/portal" className="tb-portal" title="Open student portal demo">
          <IcGlobe size={16} /> <span>Student portal</span>
        </Link>
        <Link to="/login" className="icon-btn" aria-label="Sign out"><IcLogout size={17} /></Link>
      </div>
    </header>
  )
}

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const loc = useLocation()
  useEffect(() => {
    setDrawer(false)
    window.scrollTo({ top: 0 })
  }, [loc.pathname])
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 960px)')
    const h = (e) => e.matches && setCollapsed(false)
    mq.addEventListener('change', h)
    return () => mq.removeEventListener('change', h)
  }, [])
  return (
    <div className="app" data-rail={collapsed ? 'true' : undefined}>
      <Sidebar collapsed={collapsed} setCollapsed={setCollapsed} onNavigate={() => setDrawer(false)} />
      {drawer && (
        <div className="drawer-scrim" onClick={() => setDrawer(false)}>
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-top">
              <span>Navigation</span>
              <button className="x-btn" onClick={() => setDrawer(false)}><IcX size={17} /></button>
            </div>
            <Sidebar collapsed={false} setCollapsed={() => {}} onNavigate={() => setDrawer(false)} mobile />
          </div>
        </div>
      )}
      <div className="main">
        <Topbar onMenu={() => setDrawer(true)} />
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

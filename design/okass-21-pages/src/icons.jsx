import React from 'react'

const S = ({ children, size = 16, stroke = 1.7, ...p }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={stroke}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...p}
  >
    {children}
  </svg>
)

export const IcConsole = (p) => (<S {...p}><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></S>)
export const IcLayers = (p) => (<S {...p}><path d="M12 3l8 4.5-8 4.5-8-4.5L12 3Z" /><path d="M4 12l8 4.5 8-4.5" /><path d="M4 16.5L12 21l8-4.5" /></S>)
export const IcBook = (p) => (<S {...p}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5Z" /><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5Z" /></S>)
export const IcWallet = (p) => (<S {...p}><rect x="3" y="6" width="18" height="13" rx="2.5" /><path d="M3 10h18" /><circle cx="17" cy="14.5" r="1.2" /></S>)
export const IcRefresh = (p) => (<S {...p}><path d="M20 11a8 8 0 1 0-2.5 6.4" /><path d="M20 5v6h-6" /></S>)
export const IcGear = (p) => (<S {...p}><circle cx="12" cy="12" r="3.2" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 9 19.3a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.7 15a1.7 1.7 0 0 0-1.56-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.7 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.7 1.7 1.7 0 0 0 10 3.14V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.3 9v.1A1.7 1.7 0 0 0 20.86 10H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></S>)
export const IcGrid = (p) => (<S {...p}><rect x="3" y="3" width="7.5" height="7.5" rx="1.6" /><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.6" /><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.6" /><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.6" /></S>)
export const IcUsers = (p) => (<S {...p}><circle cx="9" cy="8" r="3.4" /><path d="M3 20a6 6 0 0 1 12 0" /><path d="M16 5.2a3.4 3.4 0 0 1 0 6.4" /><path d="M18 20a6 6 0 0 0-2.4-4.8" /></S>)
export const IcCalendar = (p) => (<S {...p}><rect x="3" y="5" width="18" height="16" rx="2.4" /><path d="M3 10h18M8 3v4M16 3v4" /></S>)
export const IcInbox = (p) => (<S {...p}><path d="M4 13h4l1.5 3h5L16 13h4" /><path d="M4 13 6.4 5.6A2 2 0 0 1 8.3 4h7.4a2 2 0 0 1 1.9 1.6L20 13v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4Z" /></S>)
export const IcChart = (p) => (<S {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></S>)
export const IcNote = (p) => (<S {...p}><path d="M6 3h8l5 5v13H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" /><path d="M14 3v5h5M8.5 13h7M8.5 17h4.5" /></S>)
export const IcList = (p) => (<S {...p}><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" /></S>)
export const IcCash = (p) => (<S {...p}><rect x="2.5" y="6" width="19" height="12" rx="2.2" /><circle cx="12" cy="12" r="2.6" /><path d="M6 12h.01M18 12h.01" /></S>)
export const IcReceipt = (p) => (<S {...p}><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3Z" /><path d="M9 8h6M9 12h6" /></S>)
export const IcCard = (p) => (<S {...p}><rect x="2.5" y="5" width="19" height="14" rx="2.4" /><path d="M2.5 10h19M6 14.5h4" /></S>)
export const IcTrend = (p) => (<S {...p}><path d="M3 17l5.5-6 4 4L21 6" /><path d="M16 6h5v5" /></S>)
export const IcShield = (p) => (<S {...p}><path d="M12 3l7.5 3v6c0 4.4-3 7.6-7.5 9-4.5-1.4-7.5-4.6-7.5-9V6L12 3Z" /><path d="M9 12l2 2 4-4" /></S>)
export const IcKey = (p) => (<S {...p}><circle cx="8" cy="8" r="4.2" /><path d="M11 11l9 9M17 17l2-2M14.5 14.5l2-2" /></S>)
export const IcPlug = (p) => (<S {...p}><path d="M9 3v5M15 3v5" /><path d="M6 8h12v3a6 6 0 0 1-12 0V8Z" /><path d="M12 17v4" /></S>)
export const IcSearch = (p) => (<S {...p}><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></S>)
export const IcBell = (p) => (<S {...p}><path d="M18 9a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6" /><path d="M10.3 20a2 2 0 0 0 3.4 0" /></S>)
export const IcPlus = (p) => (<S {...p}><path d="M12 5v14M5 12h14" /></S>)
export const IcChevR = (p) => (<S {...p}><path d="M9 5l7 7-7 7" /></S>)
export const IcChevD = (p) => (<S {...p}><path d="M5 9l7 7 7-7" /></S>)
export const IcChevL = (p) => (<S {...p}><path d="M15 5l-7 7 7 7" /></S>)
export const IcDots = (p) => (<S {...p}><circle cx="12" cy="5" r="1.1" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none" /><circle cx="12" cy="19" r="1.1" fill="currentColor" stroke="none" /></S>)
export const IcX = (p) => (<S {...p}><path d="M6 6l12 12M18 6L6 18" /></S>)
export const IcCheck = (p) => (<S {...p}><path d="M4.5 12.5l5 5 10-11" /></S>)
export const IcArrowL = (p) => (<S {...p}><path d="M19 12H5M11 6l-6 6 6 6" /></S>)
export const IcArrowR = (p) => (<S {...p}><path d="M5 12h14M13 6l6 6-6 6" /></S>)
export const IcDownload = (p) => (<S {...p}><path d="M12 3v12M7.5 10.5L12 15l4.5-4.5" /><path d="M4 19h16" /></S>)
export const IcUpload = (p) => (<S {...p}><path d="M12 16V4M7.5 8.5L12 4l4.5 4.5" /><path d="M4 19h16" /></S>)
export const IcFilter = (p) => (<S {...p}><path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z" /></S>)
export const IcEdit = (p) => (<S {...p}><path d="M4 20h4L20 8l-4-4L4 16v4Z" /><path d="M14 6l4 4" /></S>)
export const IcTrash = (p) => (<S {...p}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /><path d="M10 11v6M14 11v6" /></S>)
export const IcSend = (p) => (<S {...p}><path d="M21 3L3 10.5l7 2.5 2.5 7L21 3Z" /><path d="M10 13l4-4" /></S>)
export const IcPhone = (p) => (<S {...p}><path d="M7 3h3l2 5-2.5 1.5a12 12 0 0 0 5 5L16 12l5 2v3a2.5 2.5 0 0 1-2.7 2.5A16.5 16.5 0 0 1 4.5 5.7A2.5 2.5 0 0 1 7 3Z" /></S>)
export const IcBuilding = (p) => (<S {...p}><rect x="4" y="3" width="16" height="18" rx="1.8" /><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M10 21v-3h4v3" /></S>)
export const IcSparkle = (p) => (<S {...p}><path d="M12 3l1.9 5.3L19 10.2l-5.1 1.9L12 17.4l-1.9-5.3L5 10.2l5.1-1.9L12 3Z" /><path d="M18.5 16.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" /></S>)
export const IcClock = (p) => (<S {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></S>)
export const IcAlert = (p) => (<S {...p}><path d="M12 4l8.5 15H3.5L12 4Z" /><path d="M12 10v4M12 17h.01" /></S>)
export const IcLogout = (p) => (<S {...p}><path d="M15 4h3.5A1.5 1.5 0 0 1 20 5.5v13A1.5 1.5 0 0 1 18.5 20H15" /><path d="M11 8l-4 4 4 4M7 12h9" /></S>)
export const IcMenu = (p) => (<S {...p}><path d="M4 7h16M4 12h16M4 17h16" /></S>)
export const IcUser = (p) => (<S {...p}><circle cx="12" cy="8" r="3.6" /><path d="M5 20a7 7 0 0 1 14 0" /></S>)
export const IcMail = (p) => (<S {...p}><rect x="3" y="5" width="18" height="14" rx="2.2" /><path d="M3.5 7l8.5 6 8.5-6" /></S>)
export const IcCopy = (p) => (<S {...p}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M15 6.5V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h1.5" /></S>)
export const IcLink = (p) => (<S {...p}><path d="M10 13a4.5 4.5 0 0 0 6.4 0l2.3-2.3a4.5 4.5 0 0 0-6.4-6.4L11 5.6" /><path d="M14 11a4.5 4.5 0 0 0-6.4 0l-2.3 2.3a4.5 4.5 0 0 0 6.4 6.4l1.3-1.3" /></S>)
export const IcStar = (p) => (<S {...p}><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9L3.5 9.7l5.9-.8L12 3.5Z" /></S>)
export const IcUp = (p) => (<S {...p}><path d="M12 19V5M6 11l6-6 6 6" /></S>)
export const IcDown = (p) => (<S {...p}><path d="M12 5v14M6 13l6 6 6-6" /></S>)
export const IcEye = (p) => (<S {...p}><path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.6" /></S>)
export const IcLock = (p) => (<S {...p}><rect x="4.5" y="10" width="15" height="10.5" rx="2.2" /><path d="M8 10V7.5a4 4 0 0 1 8 0V10" /></S>)
export const IcGlobe = (p) => (<S {...p}><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 3 2.5 14 0 17M12 3.5c-2.5 3-2.5 14 0 17" /></S>)
export const IcPrint = (p) => (<S {...p}><path d="M7 9V3h10v6" /><rect x="3.5" y="9" width="17" height="7" rx="2" /><path d="M7 16h10v5H7v-5Z" /></S>)
export const IcSwap = (p) => (<S {...p}><path d="M4 8h13M14 5l3 3-3 3" /><path d="M20 16H7M10 13l-3 3 3 3" /></S>)
export const IcTarget = (p) => (<S {...p}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="0.8" fill="currentColor" stroke="none" /></S>)
export const IcPin = (p) => (<S {...p}><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z" /><circle cx="12" cy="10" r="2.6" /></S>)
export const IcLogo = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M6.2 18.4V9.6a5.8 5.8 0 0 1 11.6 0v8.8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M11.4 18.4v-4.2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
)
export const IcCode = (p) => (<S {...p}><path d="M9 7.5L4.5 12 9 16.5" /><path d="M15 7.5L19.5 12 15 16.5" /></S>)
export const IcDevice = (p) => (<S {...p}><rect x="7" y="2.5" width="10" height="19" rx="2.4" /><path d="M10.6 18.6h2.8" /></S>)
export const IcSpark = (p) => (<S {...p}><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" /></S>)

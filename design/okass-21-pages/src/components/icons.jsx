import React from 'react'

const S = ({ children, size = 16, stroke = 1.7, fill = 'none', ...p }) => (
  <svg
    width={size} height={size} viewBox="0 0 24 24"
    fill={fill} stroke="currentColor" strokeWidth={stroke}
    strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" {...p}
  >
    {children}
  </svg>
)

export const IcGrid = (p) => <S {...p}><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></S>
export const IcMonitor = (p) => <S {...p}><rect x="2.5" y="3.5" width="19" height="13" rx="2.5"/><path d="M8 20.5h8M12 16.5v4"/></S>
export const IcLayers = (p) => <S {...p}><path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/></S>
export const IcBook = (p) => <S {...p}><path d="M4 4.5A2 2 0 016 3h5v17H6a2 2 0 00-2 2V4.5z"/><path d="M20 4.5A2 2 0 0018 3h-5v17h5a2 2 0 012 2V4.5z"/></S>
export const IcWallet = (p) => <S {...p}><rect x="2.5" y="5.5" width="19" height="14" rx="3"/><path d="M2.5 10h19"/><circle cx="17.5" cy="15" r="1.2"/></S>
export const IcCard = (p) => <S {...p}><rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="M2.5 9.5h19"/></S>
export const IcRepeat = (p) => <S {...p}><path d="M3 8a4 4 0 014-4h11l-2.5-2.5M21 16a4 4 0 01-4 4H6l2.5 2.5"/><path d="M18 4l-2.5 2.5M6 20l2.5-2.5"/></S>
export const IcGear = (p) => <S {...p}><circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M4.2 6.8l2.1 2.1M17.7 15.1l2.1 2.1M2.5 12h3M18.5 12h3M4.2 17.2l2.1-2.1M17.7 8.9l2.1-2.1"/></S>
export const IcInbox = (p) => <S {...p}><path d="M3 12.5l2.6-7A2.5 2.5 0 018 4h8a2.5 2.5 0 012.4 1.5l2.6 7"/><path d="M3 12.5V18a2 2 0 002 2h14a2 2 0 002-2v-5.5h-5a3 3 0 01-6 0H3z"/></S>
export const IcUsers = (p) => <S {...p}><circle cx="9" cy="8" r="3.4"/><path d="M2.8 20.2a6.4 6.4 0 0112.4 0"/><path d="M16.5 5.2a3.4 3.4 0 010 6.5M18 20.2a6.4 6.4 0 00-2-4.2"/></S>
export const IcUser = (p) => <S {...p}><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5a7.5 7.5 0 0115 0"/></S>
export const IcCal = (p) => <S {...p}><rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/></S>
export const IcCheck = (p) => <S {...p}><path d="M4.5 12.5l5 5 10-11"/></S>
export const IcCheckCircle = (p) => <S {...p}><circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.6 2.6L16.2 9"/></S>
export const IcX = (p) => <S {...p}><path d="M6 6l12 12M18 6L6 18"/></S>
export const IcPlus = (p) => <S {...p}><path d="M12 5v14M5 12h14"/></S>
export const IcSearch = (p) => <S {...p}><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/></S>
export const IcBell = (p) => <S {...p}><path d="M18 8.5a6 6 0 10-12 0c0 5-2 6-2 6h16s-2-1-2-6z"/><path d="M10.3 20.5a2 2 0 003.4 0"/></S>
export const IcDots = (p) => <S {...p}><circle cx="12" cy="5" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.4" fill="currentColor" stroke="none"/></S>
export const IcChevR = (p) => <S {...p}><path d="M9 5l7 7-7 7"/></S>
export const IcChevL = (p) => <S {...p}><path d="M15 5l-7 7 7 7"/></S>
export const IcChevD = (p) => <S {...p}><path d="M5 9l7 7 7-7"/></S>
export const IcArrowR = (p) => <S {...p}><path d="M4 12h15M13 6l6 6-6 6"/></S>
export const IcArrowUp = (p) => <S {...p}><path d="M12 19V5M6 11l6-6 6 6"/></S>
export const IcArrowDown = (p) => <S {...p}><path d="M12 5v14M6 13l6 6 6-6"/></S>
export const IcTrend = (p) => <S {...p}><path d="M3 16.5l5.5-5.5 3.5 3.5L21 5"/><path d="M15 5h6v6"/></S>
export const IcMenu = (p) => <S {...p}><path d="M3 6.5h18M3 12h18M3 17.5h18"/></S>
export const IcCollapse = (p) => <S {...p}><path d="M4 4.5h6v15H4z"/><path d="M14 12h7M18 8.5l3.5 3.5L18 15.5"/></S>
export const IcSparkle = (p) => <S {...p}><path d="M12 3l1.7 4.6L18.5 9l-4.8 1.4L12 15l-1.7-4.6L5.5 9l4.8-1.4L12 3z"/><path d="M18.5 15.5l.8 2.1 2.2.7-2.2.7-.8 2.1-.8-2.1-2.2-.7 2.2-.7.8-2.1z"/></S>
export const IcShield = (p) => <S {...p}><path d="M12 3l8 3v5.5c0 5-3.4 8.2-8 9.5-4.6-1.3-8-4.5-8-9.5V6l8-3z"/><path d="M9 12l2 2 4-4"/></S>
export const IcKey = (p) => <S {...p}><circle cx="8" cy="8" r="4"/><path d="M11 11l9 9M17 17l2-2M14 14l2-2"/></S>
export const IcPlug = (p) => <S {...p}><path d="M9 3v6M15 3v6"/><path d="M6 9h12v3a6 6 0 01-12 0V9z"/><path d="M12 18v3.5"/></S>
export const IcDownload = (p) => <S {...p}><path d="M12 3v11M7.5 10L12 14.5 16.5 10"/><path d="M4 19.5h16"/></S>
export const IcFilter = (p) => <S {...p}><path d="M3 5.5h18l-7 8v6l-4-2v-4l-7-8z"/></S>
export const IcClock = (p) => <S {...p}><circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3.2 2"/></S>
export const IcAlert = (p) => <S {...p}><path d="M12 3.8l9 15.7H3l9-15.7z"/><path d="M12 10v4M12 17h.01"/></S>
export const IcInfo = (p) => <S {...p}><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.8h.01"/></S>
export const IcFile = (p) => <S {...p}><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8l-5-5z"/><path d="M14 3v5h5"/></S>
export const IcReceipt = (p) => <S {...p}><path d="M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21V3z"/><path d="M9 8h6M9 12h6"/></S>
export const IcChart = (p) => <S {...p}><path d="M4 20V10M10 20V5M16 20v-7M22 20H2"/></S>
export const IcHeat = (p) => <S {...p}><rect x="3" y="3" width="6" height="6" rx="1.4"/><rect x="15" y="3" width="6" height="6" rx="1.4"/><rect x="3" y="15" width="6" height="6" rx="1.4"/><rect x="15" y="15" width="6" height="6" rx="1.4"/></S>
export const IcNotebook = (p) => <S {...p}><rect x="5" y="3.5" width="15" height="17" rx="2.5"/><path d="M9 8h7M9 12h7M9 16h4"/><path d="M3 8h2M3 13h2"/></S>
export const IcLogout = (p) => <S {...p}><path d="M15 4.5H18a2 2 0 012 2v11a2 2 0 01-2 2h-3"/><path d="M10 8l-4 4 4 4M6 12h9"/></S>
export const IcMail = (p) => <S {...p}><rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="M3 7l9 6 9-6"/></S>
export const IcPhone = (p) => <S {...p}><path d="M6.5 3.5h3l1.5 4.5-2 1.4a11 11 0 005.6 5.6l1.4-2 4.5 1.5v3a2 2 0 01-2.2 2A16.6 16.6 0 014.5 5.7 2 2 0 016.5 3.5z"/></S>
export const IcPin = (p) => <S {...p}><path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></S>
export const IcLink = (p) => <S {...p}><path d="M10 14a4.5 4.5 0 006.4 0l3-3a4.5 4.5 0 00-6.4-6.4l-1.5 1.5"/><path d="M14 10a4.5 4.5 0 00-6.4 0l-3 3a4.5 4.5 0 006.4 6.4l1.5-1.5"/></S>
export const IcCopy = (p) => <S {...p}><rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 5.5A2 2 0 0013.5 3.5h-8a2 2 0 00-2 2v8a2 2 0 002 2"/></S>
export const IcEdit = (p) => <S {...p}><path d="M4 20h4l10.5-10.5a2.1 2.1 0 00-3-3L5 17v3z"/><path d="M14.5 5.5l4 4"/></S>
export const IcTrash = (p) => <S {...p}><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/></S>
export const IcPause = (p) => <S {...p}><rect x="7" y="4.5" width="3.5" height="15" rx="1.2"/><rect x="13.5" y="4.5" width="3.5" height="15" rx="1.2"/></S>
export const IcPlay = (p) => <S {...p}><path d="M7 4.5l12 7.5-12 7.5v-15z"/></S>
export const IcSend = (p) => <S {...p}><path d="M21 3L10.5 13.5M21 3l-7 18-3.5-7.5L3 10 21 3z"/></S>
export const IcUpload = (p) => <S {...p}><path d="M12 20V8M7.5 12.5L12 8l4.5 4.5"/><path d="M4 4h16"/></S>
export const IcBook2 = IcBook
export const IcTarget = (p) => <S {...p}><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/></S>
export const IcFlag = (p) => <S {...p}><path d="M5 21V4M5 4h11l-1.5 4L16 12H5"/></S>
export const IcLock = (p) => <S {...p}><rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/></S>
export const IcEye = (p) => <S {...p}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></S>
export const IcBuilding = (p) => <S {...p}><rect x="4" y="3.5" width="16" height="17" rx="2"/><path d="M9 8h2M13 8h2M9 12h2M13 12h2M9 16h6"/></S>
export const IcZap = (p) => <S {...p}><path d="M13 3L5 13.5h6L10 21l8-10.5h-6L13 3z"/></S>
export const IcGrad = (p) => <S {...p}><path d="M12 4l9.5 4.5L12 13 2.5 8.5 12 4z"/><path d="M6.5 10.5V16c0 1.7 2.5 3 5.5 3s5.5-1.3 5.5-3v-5.5"/></S>
export const IcNote = (p) => <S {...p}><path d="M4.5 4.5h15v11l-4 4h-11v-15z"/><path d="M15.5 19.5v-4h4"/></S>

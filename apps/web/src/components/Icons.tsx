import type { CSSProperties } from 'react';

export type IconName =
  | 'grid'
  | 'receipt'
  | 'chef'
  | 'box'
  | 'chart'
  | 'sync'
  | 'settings'
  | 'search'
  | 'plus'
  | 'minus'
  | 'close'
  | 'check'
  | 'arrow'
  | 'logout'
  | 'chevron'
  | 'store'
  | 'wifi'
  | 'offline'
  | 'clock'
  | 'cash'
  | 'card'
  | 'bank'
  | 'bag'
  | 'table'
  | 'trash'
  | 'print'
  | 'download'
  | 'alert'
  | 'edit'
  | 'coffee'
  | 'menu'
  | 'lock'
  | 'user';

const paths: Record<IconName, React.ReactNode> = {
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  receipt: (
    <>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
      <path d="M9 7h6M9 11h6M9 15h3" />
    </>
  ),
  chef: (
    <>
      <path d="M7 15a5 5 0 0 1-1-9 6 6 0 0 1 12 0 5 5 0 0 1-1 9v5H7Z" />
      <path d="M7 16h10M10 11v4m4-4v4" />
    </>
  ),
  box: (
    <>
      <path d="m12 3 9 5-9 5-9-5 9-5Zm9 5v9l-9 5-9-5V8m9 5v9M7 5.8l10 5.5" />
    </>
  ),
  chart: (
    <>
      <path d="M3 3v18h18M7 16v-5m5 5V6m5 10V9" />
    </>
  ),
  sync: (
    <>
      <path d="M20 7a9 9 0 0 0-15-2L2 8m0-5v5h5M4 17a9 9 0 0 0 15 2l3-3m0 5v-5h-5" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h16M4 17h16" />
      <circle cx="9" cy="7" r="3" />
      <circle cx="15" cy="17" r="3" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 5 5" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  check: <path d="m5 12 4 4L19 6" />,
  arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
  logout: (
    <>
      <path d="M10 4H4v16h6M9 12h12m-5-5 5 5-5 5" />
    </>
  ),
  chevron: <path d="m6 9 6 6 6-6" />,
  store: (
    <>
      <path d="M4 10v11h16V10M3 10l2-7h14l2 7M8 21v-7h8v7" />
      <path d="M3 10c1 3 4 3 6 0 2 3 4 3 6 0 2 3 5 3 6 0" />
    </>
  ),
  wifi: (
    <>
      <path d="M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0m-11 4a6 6 0 0 1 8 0" />
      <circle cx="12" cy="20" r=".7" />
    </>
  ),
  offline: (
    <>
      <path d="m3 3 18 18M2 8a17 17 0 0 1 4-2m4-1a16 16 0 0 1 12 3M5 12a11 11 0 0 1 5-2m5 0a11 11 0 0 1 4 2m-11 4a6 6 0 0 1 8 0" />
      <circle cx="12" cy="20" r=".7" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v6l4 2" />
    </>
  ),
  cash: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <circle cx="12" cy="12" r="3" />
      <path d="M5 9h1m12 6h1" />
    </>
  ),
  card: (
    <>
      <rect x="2" y="4" width="20" height="16" rx="3" />
      <path d="M2 9h20M6 15h4" />
    </>
  ),
  bank: (
    <>
      <path d="m3 8 9-5 9 5H3Zm2 3v7m5-7v7m4-7v7m5-7v7M2 21h20" />
    </>
  ),
  bag: (
    <>
      <path d="M5 7h14l2 14H3L5 7Z" />
      <path d="M9 8V5a3 3 0 0 1 6 0v3" />
    </>
  ),
  table: (
    <>
      <rect x="2" y="6" width="20" height="4" rx="1" />
      <path d="M5 10v11m14-11v11M8 3h8" />
    </>
  ),
  trash: (
    <>
      <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" />
    </>
  ),
  print: (
    <>
      <path d="M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6Z" />
      <path d="M17 11h1" />
    </>
  ),
  download: (
    <>
      <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
    </>
  ),
  alert: (
    <>
      <path d="m12 3 10 18H2L12 3Z" />
      <path d="M12 9v5m0 3v.2" />
    </>
  ),
  edit: (
    <>
      <path d="m15 4 5 5M3 21l5-1L21 7a2 2 0 0 0-4-4L4 16l-1 5Z" />
    </>
  ),
  coffee: (
    <>
      <path d="M4 8h13v6a6.5 6.5 0 0 1-13 0V8Zm13 1h2a3 3 0 0 1 0 6h-2M3 22h16M7 2v3m5-3v3" />
    </>
  ),
  menu: <path d="M3 6h18M3 12h18M3 18h18" />,
  lock: (
    <>
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="7" r="4" />
      <path d="M4 21v-3a8 8 0 0 1 16 0v3" />
    </>
  ),
};

export function Icon({
  name,
  size = 20,
  className = '',
  style,
}: {
  name: IconName;
  size?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={style}
    >
      {paths[name]}
    </svg>
  );
}

export function ProductArt({
  name,
  category,
  compact = false,
}: {
  name: string;
  category: string;
  compact?: boolean;
}) {
  const value = `${name} ${category}`.toLowerCase();
  const isBread = /bánh|croissant|ăn/.test(value);
  const isTea = /trà|matcha|cam|nước|chanh/.test(value);
  const isDark = /đen|espresso|americano/.test(value);
  const isBerry = /dâu|berry/.test(value);
  const color = isBerry ? '#bd6d6f' : isTea ? '#b3bb82' : isDark ? '#654333' : '#c38e65';
  return (
    <svg viewBox="0 0 200 150" className={`product-art ${compact ? 'compact' : ''}`} aria-hidden="true">
      <ellipse cx="102" cy="131" rx={isBread ? 62 : 45} ry="8" fill="#000" opacity=".07" />
      {isBread ? (
        <>
          <ellipse cx="100" cy="113" rx="67" ry="19" fill="#fffaf0" />
          <path
            d="M42 99C28 63 57 46 72 57c10-22 46-23 58 0 25-3 43 21 28 43-28 24-81 27-116-1Z"
            fill="#d99b53"
          />
          <path
            d="M61 64c13 14 18 32 15 49M91 53c13 14 20 38 19 64m14-53c11 12 16 25 15 41"
            fill="none"
            stroke="#f3c47f"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <path
            d="M45 86c-3 9 4 18 14 23m85-26c6 8 3 14-2 18"
            fill="none"
            stroke="#b9793b"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <path d="m70 39 7 80q23 13 46 0l7-80Z" fill="#ffffff" opacity=".7" />
          <path d="m74 63 5 53q21 13 42 0l5-53Z" fill={color} />
          {!isDark && (
            <path d="m74 63 2 22q24 10 48 0l2-22Z" fill={isTea ? '#e3dca5' : '#ebd7b8'} opacity=".8" />
          )}
          <ellipse
            cx="100"
            cy="63"
            rx="26"
            ry="7"
            fill={isDark ? '#392820' : isTea ? '#d1d7a1' : '#ead2af'}
          />
          <g fill="white" opacity=".4">
            <path d="m83 52 15 4-4 15-15-4Z" />
            <path d="m104 53 14-2 3 15-14 2Z" />
            <path d="m93 76 14 2-2 15-14-2Z" />
          </g>
          <path
            d="m112 71 5-50 15-10"
            fill="none"
            stroke={isTea ? '#728b61' : '#946e4b'}
            strokeWidth="6"
            strokeLinecap="round"
          />
          <ellipse cx="100" cy="39" rx="30" ry="8" fill="none" stroke="#fff" strokeWidth="3" opacity=".9" />
          <path d="m78 44 7 69" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".55" />
          {isTea && (
            <>
              <circle cx="129" cy="49" r="15" fill="#e3bc55" />
              <circle cx="129" cy="49" r="12" fill="#f6d97e" />
              <path d="M129 37v24m-10-19 20 14m-20 0 20-14" stroke="#fff2c1" strokeWidth="1.5" />
            </>
          )}
        </>
      )}
    </svg>
  );
}

import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import KioskApp from './verticals/KioskApp';
import KdsApp from './verticals/KdsApp';
import { useI18n } from './i18n/react';
import './styles.css';

function ErrorFallback() {
  const { t } = useI18n();
  return (
    <main style={{ padding: '3rem', fontFamily: 'system-ui' }}>
      <h1>{t('Giao diện cần tải lại')}</h1>
      <p>{t('Các đơn đã lưu trong máy vẫn được giữ. Hãy tải lại để tiếp tục.')}</p>
      <button onClick={() => window.location.reload()}>{t('Tải lại POS AU')}</button>
    </main>
  );
}
function LoadingFallback() {
  const { t } = useI18n();
  return <p>{t('Đang mở POS AU…')}</p>;
}

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('POS AU UI error', error.message, info.componentStack);
  }
  render() {
    if (this.state.failed) return <ErrorFallback />;
    return this.props.children;
  }
}
// KDS and Kiosk can be installed as separate PWAs on kitchen tablets or touch kiosks.
const verticalPath = window.location.pathname;
const manifestElement=document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
if (manifestElement) {
  if (verticalPath.startsWith('/kiosk')) manifestElement.href='/kiosk.webmanifest';
  else if(verticalPath.startsWith('/kds')) manifestElement.href='/kds.webmanifest';
}
if (import.meta.env.PROD && (verticalPath.startsWith('/kiosk') || verticalPath.startsWith('/kds')) && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/sw.js').catch(()=>undefined);
}
// No dev double-mount for IndexedDB/session boot; all effects still implement cleanup.
createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <React.Suspense fallback={<LoadingFallback />}>
      {window.location.pathname.startsWith('/kiosk') ? <KioskApp /> : window.location.pathname.startsWith('/kds') ? <KdsApp /> : <App />}
    </React.Suspense>
  </ErrorBoundary>
);

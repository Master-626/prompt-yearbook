import { Component, type ErrorInfo, type ReactNode } from 'react';
import { detectLocale, isLocale, t } from './i18n';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Deliberately do not log error objects: imported content must not reach logs.
  }
  render() {
    const language = document.documentElement.lang;
    const locale = isLocale(language) ? language : detectLocale();
    if (this.state.failed) return <main style={{ padding: '3rem', fontFamily: 'sans-serif' }}>
      <h1>Prompt Yearbook</h1><p>{t(locale, 'fatalError')}</p>
      <button onClick={() => window.location.reload()}>{t(locale, 'reloadPage')}</button>
    </main>;
    return this.props.children;
  }
}

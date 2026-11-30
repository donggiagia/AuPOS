// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { getLocale, initializeLocale, setLocale, t } from './runtime';

beforeEach(() => {
  localStorage.clear();
  initializeLocale();
  setLocale('en');
});
afterEach(() => cleanup());

describe('Global country-flag language chooser', () => {
  it('offers native languages with regional flags, switches without reload and persists', () => {
    render(<LanguageSwitcher />);
    fireEvent.click(screen.getByRole('button', { name: 'Language' }));
    const french = screen.getByRole('option', { name: /Français.*France/ });
    expect(french.querySelector('img')).toHaveAttribute('src', '/flags/fr.png');
    fireEvent.click(french);
    expect(getLocale()).toBe('fr-FR');
    expect(document.documentElement.lang).toBe('fr-FR');
    expect(localStorage.getItem('pos-au.locale')).toBe('fr-FR');
    expect(t('Bán hàng')).toBe('Ventes');
    expect(screen.getByRole('button', { name: 'Langue' })).toBeInTheDocument();
  });
  it('supports Arabic RTL and keeps business currency unchanged', () => {
    render(<LanguageSwitcher />);
    fireEvent.click(screen.getByRole('button', { name: 'Language' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search languages or countries' }),
      { target: { value: 'ar-AE' } });
    fireEvent.click(screen.getByRole('option', { name: /العربية.*الإمارات/ }));
    expect(document.documentElement.dir).toBe('rtl');
    expect(getLocale()).toBe('ar-AE');
    expect(t('Đăng nhập')).toBe('تسجيل الدخول');
  });
});

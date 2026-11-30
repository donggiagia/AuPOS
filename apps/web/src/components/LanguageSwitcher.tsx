import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { LOCALE_OPTIONS, displayName, getLocaleEntry } from '../i18n/locale-catalog';
import { useI18n } from '../i18n/react';

/** Local image flags make the chooser reliable on Windows, tablets and offline PWAs. */
export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const selected = getLocaleEntry(locale);
  const results = useMemo(() => {
    const needle = query.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
    return LOCALE_OPTIONS.filter((entry) => {
      const searchable = `${entry.nativeName} ${entry.market} ${entry.code}`
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
      return searchable.includes(needle);
    });
  }, [query]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onEscape);
    };
  }, [open]);

  const choose = (code: string) => {
    setLocale(code);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={rootRef} className={`language-switcher ${className}`}>
      <button
        className="language-picker-trigger" type="button" aria-label={t('Ngôn ngữ')}
        aria-expanded={open} aria-haspopup="listbox" aria-controls={open ? listId : undefined}
        onClick={() => setOpen((current) => !current)}
      >
        <img className="language-flag" src={`/flags/${selected.country}.png`} alt="" width="28" height="20" />
        <span className="language-picker-current">{selected.nativeName}</span>
        <span className="language-market-code">{selected.country.toUpperCase()}</span>
        <span className="language-caret" aria-hidden="true">⌄</span>
      </button>
      {open && (
        <section className="language-picker-panel" aria-label="Choose display language">
          <label className="language-picker-search-label">
            <span aria-hidden="true">⌕</span>
            <input ref={inputRef} type="search" value={query}
              aria-label="Search languages or countries"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search language or country…" />
          </label>
          <div id={listId} className="language-picker-options" role="listbox" aria-label="Available markets">
            {results.map((entry) => (
              <button key={entry.code} type="button" className="language-picker-option"
                role="option" aria-selected={locale === entry.code}
                onClick={() => choose(entry.code)}
              >
                <img className="language-flag" src={`/flags/${entry.country}.png`} width="29" height="21" alt="" />
                <span className="language-picker-option-copy">
                  <strong lang={entry.code}>{entry.nativeName}</strong>
                  <small>{entry.market} · {entry.code}{entry.coverage === 'preview' ? ' · Preview' : ''}</small>
                </span>
                <span className="language-selected-check" aria-hidden="true">{locale === entry.code ? '✓' : ''}</span>
              </button>
            ))}
            {results.length === 0 && <p className="language-picker-empty">No language matches your search.</p>}
          </div>
          <p className="language-picker-note">{selected.coverage === 'preview'
            ? 'Preview language: some screens still use English until translation review is complete.'
            : `${displayName(selected)} · Changes apply immediately, without reloading.`}</p>
        </section>
      )}
    </div>
  );
}

import { useEffect, useRef } from "react";
import {
  useDemoStore,
  type Contrast,
  type Language,
  type Theme,
} from "../store/demoStore";
import { Icon } from "./icons";
import "./Settings.css";

/* Settings, from the account menu (as in Notion or Linear). Three things,
   each applied at once (there is nothing to save):
   - Theme: two small pictures of the app, light and dark.
   - Contrast: Standard, Medium or High (as Material 3), on top of either
     theme; the line under it says what the level guarantees (WCAG 2.2).
   - Language: the interface language. The demo's screens are in English.
   A native modal dialog: focus stays inside, Escape and the backdrop close
   it. The backdrop only dims, without blur, so a change of theme or
   contrast shows on the page behind straight away. */
const THEMES: { id: Theme; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

const LEVELS: { id: Contrast; label: string; hint: string }[] = [
  { id: "standard", label: "Standard", hint: "The original look." },
  {
    id: "medium",
    label: "Medium",
    hint: "All text meets WCAG AA (4.5:1); fields and tiles are outlined.",
  },
  {
    id: "high",
    label: "High",
    hint: "All text meets WCAG AAA (7:1), with the firmest outlines and colours.",
  },
];

const LANGUAGES: { id: Language; label: string }[] = [
  { id: "en", label: "English (UK)" },
  { id: "de", label: "Deutsch" },
  { id: "es", label: "Español" },
  { id: "fr", label: "Français" },
  { id: "it", label: "Italiano" },
  { id: "pl", label: "Polski" },
  { id: "pt", label: "Português" },
];

export function Settings({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const theme = useDemoStore((s) => s.theme);
  const setTheme = useDemoStore((s) => s.setTheme);
  const contrast = useDemoStore((s) => s.contrast);
  const setContrast = useDemoStore((s) => s.setContrast);
  const language = useDemoStore((s) => s.language);
  const setLanguage = useDemoStore((s) => s.setLanguage);
  const level = LEVELS.find((l) => l.id === contrast) ?? LEVELS[0];

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // Focus starts on the card, not on the close button, so no ring
      // shows until the keyboard is used
      card.current?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="settings"
      aria-labelledby="settings-title"
      onClose={onClose}
      onClick={(e) => {
        // a click on the backdrop (the dialog itself, outside its card) closes it
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="settings__card" ref={card} tabIndex={-1}>
        <header className="settings__head">
          <h2 id="settings-title">Settings</h2>
          <button
            type="button"
            className="close-btn"
            aria-label="Close"
            onClick={onClose}
          >
            <Icon name="x" size={16} />
          </button>
        </header>

        <section className="settings__block" aria-labelledby="theme-label">
          <div className="settings__text">
            <strong id="theme-label">Theme</strong>
          </div>
          <div
            className="settings__themes"
            role="radiogroup"
            aria-labelledby="theme-label"
          >
            {THEMES.map((t) => {
              const on = theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={`settings__theme${on ? " settings__theme--on" : ""}`}
                  onClick={() => setTheme(t.id)}
                >
                  {/* A small picture of the app in that theme, at the chosen contrast */}
                  <span
                    className={`preview preview--${t.id} preview--${contrast}`}
                    aria-hidden="true"
                  >
                    <span className="preview__side">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span className="preview__main">
                      <i className="preview__title" />
                      <span className="preview__card">
                        <i />
                        <i />
                      </span>
                      <i className="preview__button" />
                    </span>
                  </span>
                  <span className="settings__name">
                    <Icon name={t.id === "light" ? "sun" : "moon"} size={16} />
                    {t.label}
                    <span className="settings__check" aria-hidden="true">
                      <Icon name="check" size={12} />
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="settings__row" aria-labelledby="contrast-label">
          <div className="settings__text">
            <strong id="contrast-label">Contrast</strong>
            <small id="contrast-hint" aria-live="polite">
              {level.hint}
            </small>
          </div>
          <div
            className="segmented"
            role="radiogroup"
            aria-labelledby="contrast-label"
            aria-describedby="contrast-hint"
          >
            {LEVELS.map((l) => (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={contrast === l.id}
                className={`segmented__item${contrast === l.id ? " segmented__item--on" : ""}`}
                onClick={() => setContrast(l.id)}
              >
                {l.label}
              </button>
            ))}
          </div>
        </section>

        <section className="settings__row" aria-labelledby="language-label">
          <div className="settings__text">
            <label htmlFor="settings-language" id="language-label">
              <strong>Language</strong>
            </label>
            <small id="language-hint">The demo's screens are in English.</small>
          </div>
          <span className="select">
            <Icon name="translate" size={16} className="select__icon" />
            <select
              id="settings-language"
              value={language}
              aria-describedby="language-hint"
              onChange={(e) => setLanguage(e.target.value as Language)}
            >
              {LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
            <Icon name="caretDown" size={14} className="select__caret" />
          </span>
        </section>
      </div>
    </dialog>
  );
}

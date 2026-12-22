import { LitElement, css, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { type AppTheme, defaultTheme, themeOptions } from "@sourceshot/core";
import "./glass-rim.ts";
import "./tool-dropdown.ts";

@customElement("theme-switcher")
export class ThemeSwitcher extends LitElement {
  static styles = css`
    :host {
      position: fixed;
      z-index: 20;
      top: max(22px, env(safe-area-inset-top));
      right: max(22px, env(safe-area-inset-right));
      display: flex;
      box-sizing: border-box;
      padding: 8px;
      /* Half the closed height, so the pill keeps its corners while it opens into a panel. */
      border-radius: 32px;
      background-color: color-mix(in srgb, var(--glass) 18%, transparent);
      backdrop-filter: blur(12px) saturate(var(--glass-saturation));
      -webkit-backdrop-filter: blur(12px) saturate(var(--glass-saturation));
      transition:
        background-color 200ms ease,
        backdrop-filter 200ms ease;
      box-shadow:
        0 1px 5px 0
          color-mix(in srgb, var(--glass-dark) calc(var(--glass-reflex-dark) * 10%), transparent),
        0 18px 44px 0
          color-mix(in srgb, var(--glass-dark) calc(var(--glass-reflex-dark) * 16%), transparent);
      font: inherit;
      color: inherit;
    }

    /* Open, it lies over the page's title and the card, so it frosts harder. */
    :host([open]) {
      background-color: color-mix(in srgb, var(--glass) 62%, transparent);
      backdrop-filter: blur(28px) saturate(var(--glass-saturation));
      -webkit-backdrop-filter: blur(28px) saturate(var(--glass-saturation));
    }

    @media (max-width: 560px) {
      :host {
        top: 14px;
        right: 14px;
      }
    }
  `;

  @property({ type: Boolean, reflect: true })
  open = false;

  @property({ type: String, attribute: "selected-theme" })
  selectedTheme: AppTheme = defaultTheme;

  protected override render() {
    return html`
      <glass-rim bevel="8"></glass-rim>
      <tool-dropdown
        button-class-name="theme-switcher__button"
        dropdown-name="theme"
        listbox-label="Themes"
        placement="below"
        .open=${this.open}
        .options=${themeOptions}
        .selectedValue=${this.selectedTheme}
      ></tool-dropdown>
    `;
  }
}

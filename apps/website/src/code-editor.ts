import { LitElement, css, html } from "lit";
import { customElement, query, state } from "lit/decorators.js";
import {
  type AppTheme,
  type LanguageOption,
  isAppTheme,
  languageOptions,
  renderCodeHtml,
} from "@sourceshot/core";
import { formatCode } from "./code-format.ts";
import "./components/code-window.ts";
import type { SourceCodeWindow } from "./components/code-window.ts";
import "./components/theme-switcher.ts";
import type {
  ToolDropdownSelectEvent,
  ToolDropdownToggleEvent,
} from "./components/tool-dropdown.ts";
import "./components/tool-island.ts";
import type { ToolIslandActionEvent } from "./components/tool-island.ts";
import { initialCode } from "./sample-code.ts";
import { applyTheme, getStoredTheme, storeTheme } from "./theme.ts";

type DropdownName = "language" | "theme";

@customElement("source-code-editor")
export class SourceCodeEditor extends LitElement {
  static styles = css`
    :host {
      display: block;
      font: inherit;
      color: inherit;
    }

    *,
    *::before,
    *::after {
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }

    button,
    textarea {
      font-smooth: always;
      text-rendering: geometricPrecision;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }
  `;

  @state()
  private code = initialCode;

  @state()
  private codeHtml = "";

  @state()
  private exportInProgress = false;

  @state()
  private copyInProgress = false;

  @state()
  private formatInProgress = false;

  @state()
  private openDropdown: DropdownName | undefined;

  @state()
  private selectedLanguage: LanguageOption = languageOptions[0];

  @state()
  private selectedTheme: AppTheme = getStoredTheme();

  @query("source-code-window")
  private readonly codeWindowElement?: SourceCodeWindow;

  private renderId = 0;

  private readonly handleDocumentKeydown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      this.closeDropdowns();
    }
  };

  private readonly handleDocumentPointerDown = (event: PointerEvent) => {
    if (!event.composedPath().includes(this)) {
      this.closeDropdowns();
    }
  };

  override connectedCallback() {
    super.connectedCallback();
    applyTheme(this.selectedTheme);
    document.addEventListener("keydown", this.handleDocumentKeydown);
    document.addEventListener("pointerdown", this.handleDocumentPointerDown);
    void this.updateHighlightedCode();
  }

  override disconnectedCallback() {
    document.removeEventListener("keydown", this.handleDocumentKeydown);
    document.removeEventListener("pointerdown", this.handleDocumentPointerDown);
    super.disconnectedCallback();
  }

  private closeDropdowns() {
    this.openDropdown = undefined;
  }

  private isDropdownOpen(dropdownName: DropdownName) {
    return this.openDropdown === dropdownName;
  }

  private toggleDropdown(dropdownName: DropdownName) {
    this.openDropdown = this.isDropdownOpen(dropdownName) ? undefined : dropdownName;
  }

  private async updateHighlightedCode() {
    const nextRenderId = ++this.renderId;
    const html = await renderCodeHtml(this.code, this.selectedLanguage.value, this.selectedTheme);

    if (nextRenderId !== this.renderId) {
      return;
    }

    this.codeHtml = html;
  }

  private readonly exportSnapshot = async () => {
    if (this.exportInProgress) {
      return;
    }

    const { code, selectedLanguage, selectedTheme } = this;
    this.exportInProgress = true;

    try {
      const { downloadPageSnapshot } = await import("./snapshot-export.ts");
      await downloadPageSnapshot(code, selectedLanguage.value, selectedTheme);
    } catch (error: unknown) {
      console.error("Failed to export snapshot", error);
    } finally {
      this.exportInProgress = false;
    }
  };

  private readonly copySnapshot = async () => {
    if (this.copyInProgress) {
      return;
    }

    const { code, selectedLanguage, selectedTheme } = this;
    this.copyInProgress = true;

    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
        throw new Error("Image clipboard writes are not supported in this browser.");
      }

      const png = import("./snapshot-export.ts").then(({ createPageSnapshotBlob }) =>
        createPageSnapshotBlob(code, selectedLanguage.value, selectedTheme),
      );
      // Start the clipboard write while the click's user activation is available.
      await Promise.all([
        navigator.clipboard.write([new ClipboardItem({ "image/png": png })]),
        png,
      ]);
    } catch (error: unknown) {
      console.error("Failed to copy snapshot", error);
    } finally {
      this.copyInProgress = false;
    }
  };

  private readonly formatCurrentCode = async () => {
    if (this.formatInProgress) {
      return;
    }

    const codeWindowElement = this.codeWindowElement;
    const cursorOffset = codeWindowElement?.cursorOffset ?? this.code.length;
    const scrollPosition = codeWindowElement?.scrollPosition ?? { left: 0, top: 0 };
    this.formatInProgress = true;

    try {
      const result = await formatCode(this.code, this.selectedLanguage.value, cursorOffset);

      if (!result.formatted) {
        return;
      }

      this.code = result.code;
      await this.updateHighlightedCode();
      await this.updateComplete;

      await this.codeWindowElement?.updateComplete;
      this.codeWindowElement?.restoreCursor(result.cursorOffset, scrollPosition);
    } catch (error: unknown) {
      console.error("Failed to format code", error);
    } finally {
      this.formatInProgress = false;
    }
  };

  private readonly handleCodeChange = (event: CustomEvent<{ code: string }>) => {
    this.code = event.detail.code;
    void this.updateHighlightedCode();
  };

  private selectLanguage(nextLanguage: LanguageOption) {
    this.selectedLanguage = nextLanguage;
    this.closeDropdowns();
    void this.updateHighlightedCode();
  }

  private selectTheme(nextTheme: AppTheme) {
    this.selectedTheme = nextTheme;
    applyTheme(nextTheme);
    storeTheme(nextTheme);
    this.closeDropdowns();
    void this.updateHighlightedCode();
  }

  private readonly handleDropdownToggle = (event: ToolDropdownToggleEvent) => {
    const dropdownName = event.detail.dropdownName;

    if (dropdownName !== "language" && dropdownName !== "theme") {
      return;
    }

    this.toggleDropdown(dropdownName);
  };

  /** Both dropdowns' selections arrive here, composed out of their shadow roots. */
  private readonly handleDropdownSelect = (event: ToolDropdownSelectEvent) => {
    const { dropdownName, value } = event.detail;

    if (dropdownName === "language") {
      const language = languageOptions.find((option) => option.value === value);

      if (language) {
        this.selectLanguage(language);
      }
    } else if (dropdownName === "theme" && isAppTheme(value)) {
      this.selectTheme(value);
    }
  };

  private readonly handleToolAction = (event: ToolIslandActionEvent) => {
    if (event.detail.action === "format") {
      void this.formatCurrentCode();
      return;
    }

    if (event.detail.action === "copy") {
      void this.copySnapshot();
      return;
    }

    void this.exportSnapshot();
  };

  private renderCodeWindow() {
    return html`
      <source-code-window
        .code=${this.code}
        .codeHtml=${this.codeHtml}
        .languageLabel=${this.selectedLanguage.label}
        @code-change=${this.handleCodeChange}
      ></source-code-window>
    `;
  }

  private renderThemeSwitcher() {
    return html`
      <theme-switcher
        aria-label="Theme selector"
        .open=${this.isDropdownOpen("theme")}
        .selectedTheme=${this.selectedTheme}
        @tool-dropdown-select=${this.handleDropdownSelect}
        @tool-dropdown-toggle=${this.handleDropdownToggle}
      ></theme-switcher>
    `;
  }

  private renderToolIsland() {
    return html`
      <tool-island
        aria-label="SourceShot tools"
        .copyInProgress=${this.copyInProgress}
        .exportInProgress=${this.exportInProgress}
        .formatInProgress=${this.formatInProgress}
        .languageOpen=${this.isDropdownOpen("language")}
        .selectedLanguage=${this.selectedLanguage.value}
        @tool-dropdown-select=${this.handleDropdownSelect}
        @tool-action=${this.handleToolAction}
        @tool-dropdown-toggle=${this.handleDropdownToggle}
      ></tool-island>
    `;
  }

  protected override render() {
    return html`
      ${this.renderCodeWindow()} ${this.renderThemeSwitcher()} ${this.renderToolIsland()}
    `;
  }
}

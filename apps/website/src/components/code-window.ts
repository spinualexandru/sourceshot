import { LitElement, css, html, unsafeCSS, type TemplateResult } from "lit";
import { customElement, property, query } from "lit/decorators.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import codeCardStyles from "./code-card.css?inline";

type CodeWindowOptions = {
  codeHtml?: string;
  snapshot?: boolean;
};

type CodeScrollPosition = {
  left: number;
  top: number;
};

export function renderCodeWindow({
  codeHtml = "",
  snapshot = false,
}: CodeWindowOptions = {}): TemplateResult {
  return html`
    <div class=${`code__container${snapshot ? " code__container--snapshot" : ""}`}>
      <div class=${`code__editor${snapshot ? " code__editor--snapshot" : ""}`}>
        <div class=${`code__output${snapshot ? " code__output--snapshot" : ""}`} aria-hidden="true">
          ${unsafeHTML(codeHtml)}
        </div>
      </div>
    </div>
  `;
}

@customElement("source-code-window")
export class SourceCodeWindow extends LitElement {
  static styles = [
    unsafeCSS(codeCardStyles),
    css`
      :host {
        display: block;
      }

      .code__textarea {
        position: absolute;
        z-index: 1;
        inset: 0;
        width: 100%;
        height: 100%;
        box-sizing: border-box;
        resize: none;
        border: 0;
        margin: 0;
        padding: var(--editor-padding);
        overflow: auto;
        background: transparent;
        color: transparent;
        caret-color: var(--text-h);
        font: var(--editor-font-size) / var(--editor-line-height) var(--mono);
        letter-spacing: 0;
        tab-size: 2;
        white-space: pre;
        -webkit-text-fill-color: transparent;
      }

      .code__textarea:hover,
      .code__textarea:focus {
        outline: none;
      }

      .code__textarea::selection {
        background: rgba(224, 148, 78, 0.26);
      }
    `,
  ];

  @property({ type: String })
  code = "";

  @property({ type: String, attribute: "code-html" })
  codeHtml = "";

  @property({ type: String, attribute: "language-label" })
  languageLabel = "TypeScript";

  @query(".code__output")
  private readonly codeOutputElement?: HTMLDivElement;

  @query(".code__textarea")
  private readonly codeTextAreaElement?: HTMLTextAreaElement;

  get cursorOffset() {
    return this.codeTextAreaElement?.selectionStart ?? this.code.length;
  }

  get scrollPosition(): CodeScrollPosition {
    const codeTextAreaElement = this.codeTextAreaElement;

    return {
      left: codeTextAreaElement?.scrollLeft ?? 0,
      top: codeTextAreaElement?.scrollTop ?? 0,
    };
  }

  override updated() {
    this.syncScroll();
  }

  focusEditor() {
    this.codeTextAreaElement?.focus();
  }

  restoreCursor(cursorOffset: number, scrollPosition: CodeScrollPosition) {
    const codeTextAreaElement = this.codeTextAreaElement;

    if (!codeTextAreaElement) {
      return;
    }

    codeTextAreaElement.focus();
    codeTextAreaElement.setSelectionRange(cursorOffset, cursorOffset);
    codeTextAreaElement.scrollLeft = scrollPosition.left;
    codeTextAreaElement.scrollTop = scrollPosition.top;
    this.syncScroll();
  }

  private readonly syncScroll = () => {
    const codeOutputElement = this.codeOutputElement;
    const codeTextAreaElement = this.codeTextAreaElement;

    if (!codeOutputElement || !codeTextAreaElement) {
      return;
    }

    codeOutputElement.style.transform = `translate(${-codeTextAreaElement.scrollLeft}px, ${-codeTextAreaElement.scrollTop}px)`;
  };

  private emitCodeChange(code: string) {
    this.dispatchEvent(
      new CustomEvent<{ code: string }>("code-change", {
        detail: { code },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private readonly handleCodeInput = (event: Event) => {
    this.emitCodeChange((event.currentTarget as HTMLTextAreaElement).value);
  };

  private readonly handleCodeKeydown = (event: KeyboardEvent) => {
    if (event.key !== "Tab") {
      return;
    }

    event.preventDefault();

    const codeTextAreaElement = event.currentTarget as HTMLTextAreaElement;
    const { selectionStart, selectionEnd } = codeTextAreaElement;
    codeTextAreaElement.setRangeText("  ", selectionStart, selectionEnd, "end");
    this.emitCodeChange(codeTextAreaElement.value);
  };

  protected override render() {
    return html`
      <div class="code__container">
        <div class="code__editor">
          <div class="code__output" aria-hidden="true">${unsafeHTML(this.codeHtml)}</div>
          <textarea
            class="code__textarea"
            .value=${this.code}
            spellcheck="false"
            autocapitalize="off"
            autocomplete="off"
            wrap="off"
            aria-label=${`${this.languageLabel} code editor`}
            @input=${this.handleCodeInput}
            @keydown=${this.handleCodeKeydown}
            @scroll=${this.syncScroll}
          ></textarea>
        </div>
      </div>
    `;
  }
}

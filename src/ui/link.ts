// A link in a field of its own, and the button that copies it.
import { el } from './dom.ts';

/** Whether a link would only work on this computer. */
export const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);

export class CopyButton {
  readonly element = el('button', 'copy');
  private readonly field: HTMLInputElement;
  private copied = 0;

  constructor(field: HTMLInputElement) {
    this.field = field;
    Object.assign(field, { type: 'text', readOnly: true, spellcheck: false });
    field.addEventListener('focus', () => field.select());
    this.element.type = 'button';
    this.element.addEventListener('click', () => void this.copy());
    this.reset();
  }

  reset(): void { this.label('Copy the link'); }

  private label(text: string): void { clearTimeout(this.copied); this.element.textContent = text; }

  private async copy(): Promise<void> {
    try { await navigator.clipboard.writeText(this.field.value); } catch {
      // Some browsers refuse. The link is selected then, and the usual keys copy it.
      this.field.focus();
      this.label('Press Ctrl C or Cmd C');
      return;
    }
    this.label('Copied');
    this.copied = window.setTimeout(() => this.reset(), 2600);
  }
}

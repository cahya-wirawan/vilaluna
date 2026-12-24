/** Makes an element. `html` must never hold text from outside the game. */
export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', html = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.innerHTML = html;
  return e;
};

export interface SliderOptions { label: string; min: number; max: number; step: number; value: number; show?: (v: number) => string; onInput: (v: number) => void }

/** A labelled slider with its value next to it. */
export const slider = (o: SliderOptions): { row: HTMLLabelElement; set(v: number): void } => {
  const row = el('label', 'slider'), name = el('span'), input = el('input'), out = el('output');
  name.textContent = o.label;
  Object.assign(input, { type: 'range', min: String(o.min), max: String(o.max), step: String(o.step) });
  const show = (v: number) => { out.textContent = o.show ? o.show(v) : `${Math.round(v * 100)}%`; input.setAttribute('aria-valuetext', out.textContent); };
  const set = (v: number) => { input.value = String(v); show(v); };
  input.addEventListener('input', () => { show(Number(input.value)); o.onInput(Number(input.value)); });
  set(o.value);
  row.append(name, input, out);
  return { row, set };
};

export const toggle = (label: string, value: boolean, onChange: (on: boolean) => void, hint = ''): HTMLLabelElement => {
  const row = el('label', 'toggle'), box = el('input'), text = el('span');
  box.type = 'checkbox';
  box.checked = value;
  text.textContent = label;
  if (hint) { const small = el('small'); small.textContent = hint; text.append(small); }
  box.addEventListener('change', () => onChange(box.checked));
  row.append(box, text);
  return row;
};

/** One choice out of a few, shown side by side. */
export const choice = <T extends string>(label: string, options: readonly (readonly [T, string])[], value: T, onChange: (v: T) => void): HTMLFieldSetElement => {
  const set = el('fieldset', 'choice'), legend = el('legend'), group = `choice-${label.replace(/\W/g, '')}`;
  legend.textContent = label;
  set.append(legend);
  for (const [key, text] of options) {
    const row = el('label'), box = el('input'), span = el('span');
    Object.assign(box, { type: 'radio', name: group, value: key, checked: key === value });
    span.textContent = text;
    box.addEventListener('change', () => { if (box.checked) onChange(key); });
    row.append(box, span);
    set.append(row);
  }
  return set;
};

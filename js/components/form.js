// Form fields and a config-driven form with validation.
import { h } from '../core/dom.js';
import { currencySymbol } from '../core/format.js';

// Rows for `ref` selects come from a source the app registers at boot, so this component never touches storage.
let refRows = () => [];
export const setRefSource = (fn) => { refRows = fn; };

// Options for selects: static [{value,label}] or a reference to another collection.
export function optionsFor(f, values = {}) {
  if (typeof f.options === 'function') return f.options(values);
  if (f.options) return f.options.map((o) => (typeof o === 'object' ? o : { value: o, label: o }));
  if (f.ref) {
    const rows = refRows(f.ref).filter(f.refFilter || (() => true));
    return rows.map((r) => ({ value: r.id, label: f.refLabel ? f.refLabel(r) : r.name || r.code || r.plate || r.id }));
  }
  return [];
}

function control(f, value, values) {
  const common = { id: `f-${f.key}`, name: f.key, required: f.required, disabled: f.disabled, readonly: f.readonly };
  if (f.type === 'select') {
    return h('select', { ...common, class: 'select' },
      !f.required || f.placeholder ? h('option', { value: '' }, f.placeholder || '—') : null,
      optionsFor(f, values).map((o) => h('option', { value: o.value, selected: String(o.value) === String(value ?? '') }, o.label)));
  }
  if (f.type === 'textarea') return h('textarea', { ...common, class: 'textarea', rows: 3 }, value ?? '');
  if (f.type === 'checkbox') return h('label', { class: 'check' }, h('input', { ...common, type: 'checkbox', checked: Boolean(value) }), f.checkLabel || 'Yes');
  const type = f.type === 'money' ? 'number' : f.type || 'text';
  const input = h('input', {
    ...common, type, class: ['input', (type === 'number') && 'num'], value: value ?? '',
    min: f.min, max: f.max, step: f.step ?? (type === 'number' ? 'any' : null), placeholder: f.placeholder,
    maxlength: f.maxlength, inputmode: type === 'number' ? 'decimal' : null,
  });
  if (f.type === 'money') return h('div', { class: 'input-wrap' }, h('span', { class: 'prefix' }, currencySymbol()), input);
  return input;
}

export function field(f, value, values = {}) {
  return h('div', { class: ['field', f.span === 2 && 'span-2'], 'data-key': f.key },
    f.type !== 'checkbox' || f.label ? h('label', { for: `f-${f.key}` }, f.label, f.required ? h('span', { class: 'req' }, ' *') : null) : null,
    control(f, value, values),
    f.hint && h('span', { class: 'hint' }, f.hint),
    h('span', { class: 'err' }));
}

function readValue(el, f) {
  const input = el.querySelector(`[name="${f.key}"]`);
  if (!input) return undefined;
  if (f.type === 'checkbox') return input.checked;
  if (f.type === 'number' || f.type === 'money') return input.value === '' ? null : Number(input.value);
  return input.value.trim();
}

// fields: [{ key, label, type, required, min, max, options|ref, span, section, validate(v, values) }]
export function form({ fields, values = {}, onChange }) {
  const el = h('form', { class: 'form-grid', novalidate: true, onSubmit: (e) => e.preventDefault() },
    fields.map((f) => (f.section ? h('div', { class: 'form-section' }, f.section) : field(f, values[f.key], values))));
  const inputs = fields.filter((f) => !f.section);
  const getValues = () => Object.fromEntries(inputs.map((f) => [f.key, readValue(el, f)]));
  if (onChange) el.addEventListener('input', () => onChange(getValues(), el));

  function validate() {
    const vals = getValues();
    let ok = true;
    inputs.forEach((f) => {
      const v = vals[f.key];
      let err = '';
      if (f.required && (v === '' || v === null || v === undefined)) err = 'Required';
      else if (f.min !== undefined && v !== null && v < f.min) err = `Must be ≥ ${f.min}`;
      else if (f.max !== undefined && v !== null && v > f.max) err = `Must be ≤ ${f.max}`;
      else if (f.validate) err = f.validate(v, vals) || '';
      const wrap = el.querySelector(`[data-key="${f.key}"]`);
      wrap?.classList.toggle('error', Boolean(err));
      if (wrap) wrap.querySelector('.err').textContent = err;
      if (err) ok = false;
    });
    if (!ok) el.querySelector('.field.error input, .field.error select')?.focus();
    return ok ? vals : null;
  }
  return { el, getValues, validate };
}

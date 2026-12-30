const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

class Markup {
  constructor(value) {
    this.value = value;
  }

  toString() {
    return this.value;
  }
}

function render(value) {
  if (value === null || value === undefined || value === false) return '';
  if (value instanceof Markup) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  return String(value).replace(/[&<>"']/g, (char) => ENTITIES[char]);
}

// Marks trusted markup (for example, an SVG we generated) so it is not escaped.
export const raw = (value) => new Markup(String(value));

// Template tag that escapes every interpolated value by default.
export function html(strings, ...values) {
  return new Markup(strings.reduce((out, part, i) => out + render(values[i - 1]) + part));
}

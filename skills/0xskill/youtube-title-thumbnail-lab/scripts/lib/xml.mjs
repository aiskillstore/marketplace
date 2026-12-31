// Escaping for text placed inside SVG markup.

export function esc(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function attr(text) {
  return esc(text).replace(/"/g, "&quot;");
}

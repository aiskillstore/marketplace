// Shared constants: canvas size, YouTube limits, layout names, fonts and default brand colors.

export const RESVG_PACKAGE = "@resvg/resvg-js";
export const RESVG_VERSION = "2.6.2";
export const W = 1280;
export const H = 720;
export const MAX_CONCEPTS = 3; // YouTube's A/B test compares up to 3 thumbnails
export const TITLE_MAX = 100; // YouTube title limit, characters
export const MOBILE_UPLOAD_BYTES = 2 * 1024 * 1024; // YouTube Help: 2 MB for video thumbnails uploaded from mobile
export const IMAGE_MAX_BYTES = 20 * 1024 * 1024;
export const WORD_BUDGET = 4;
export const TEXT_CONTRAST = 4.5; // WCAG 2.2 normal text; thumbnails are seen small, so large-text 3:1 is not enough
export const GRAPHIC_CONTRAST = 3; // WCAG 2.2 non-text contrast
export const STAMP_ZONE = { x: W - 230, y: H - 100, w: 230, h: 100 }; // where the player's duration stamp sits (guidance)
export const LAYOUTS = ["text-left", "big-number", "face-words", "split", "screenshot-callout"];
export const SUBJECTS = ["face", "product", "screenshot", "object", "none"];
export const SHAPES = ["none", "arrow", "circle", "both"];
export const HEADLINE_FONT = "'Arial Black', Arial, Helvetica, 'Liberation Sans', 'DejaVu Sans', sans-serif";
export const UI_FONT = "Arial, Helvetica, 'Liberation Sans', 'DejaVu Sans', sans-serif";
export const CJK_FONTS = ["PingFang SC", "Hiragino Sans", "Hiragino Sans GB", "Apple SD Gothic Neo", "Noto Sans CJK SC", "Noto Sans CJK JP", "Noto Sans CJK KR", "Source Han Sans SC", "Microsoft YaHei", "Yu Gothic", "Malgun Gothic"];
export const DEFAULT_BRAND = { background: "#111827", text: "#FFFFFF", accent: "#FACC15", accentText: "#111827", font: HEADLINE_FONT, weight: 900, uppercase: true, highlight: "box", shadow: true };
export const COLOR_KEYS = ["background", "background2", "text", "accent", "accentText", "beforeBackground"];
export const CJK = /[ᄀ-ᇿ⺀-鿿가-힯豈-﫿＀-￯]/u;
export const EMOJI = /\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]|\u{FE0F}/u;
export const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

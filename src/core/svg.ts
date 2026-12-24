// SVG logos can carry scripts, links and requests to other websites. They are
// shown with <img>, where none of that runs, but the file itself is also served
// from the owner's site and can be opened directly. So a logo is read as strict
// XML, and only what is listed here is kept: drawing elements, their attributes,
// and links and styles that stay inside the file. The rest (the private data of
// drawing programs, unknown tags) is left out. Scripts, embedded web pages and
// links to other websites are refused with a reason instead, so that nobody is
// surprised by a logo that lost a part.
//
// An upload and an imported zip both go through cleanSvg, so a logo the editor
// takes can always be opened again. No DOM here: this also runs in Node.

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';

const words = (text: string) => new Set(text.trim().split(/\s+/));

const ELEMENTS = words(`
  svg g defs symbol use image switch a style title desc
  path rect circle ellipse line polyline polygon
  text tspan textPath marker pattern linearGradient radialGradient stop clipPath mask
  filter feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting
  feDisplacementMap feDistantLight feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR feGaussianBlur
  feImage feMerge feMergeNode feMorphology feOffset fePointLight feSpecularLighting feSpotLight feTile feTurbulence
  animate animateMotion animateTransform set mpath
  font font-face font-face-src font-face-name glyph missing-glyph hkern vkern`);

/** Attributes that hold plain data: they cannot load or run anything. */
const PLAIN_ATTRIBUTES = words(`
  id class lang tabindex role type media version baseProfile viewBox preserveAspectRatio zoomAndPan enable-background
  requiredFeatures requiredExtensions systemLanguage externalResourcesRequired
  x y x1 y1 x2 y2 cx cy r rx ry fx fy fr width height d points pathLength offset dx dy rotate textLength lengthAdjust
  startOffset method spacing side markerWidth markerHeight markerUnits refX refY orient
  gradientUnits spreadMethod patternUnits patternContentUnits clipPathUnits maskUnits maskContentUnits
  filterUnits primitiveUnits filterRes in in2 result mode values operator k1 k2 k3 k4 stdDeviation edgeMode order
  kernelMatrix divisor bias targetX targetY preserveAlpha kernelUnitLength surfaceScale diffuseConstant
  specularConstant specularExponent limitingConeAngle pointsAtX pointsAtY pointsAtZ z azimuth elevation scale
  xChannelSelector yChannelSelector radius baseFrequency numOctaves seed stitchTiles tableValues slope intercept
  amplitude exponent
  attributeName attributeType begin dur end min max restart repeatCount repeatDur fill calcMode keyTimes keySplines
  keyPoints path origin from to by additive accumulate
  horiz-origin-x horiz-origin-y horiz-adv-x vert-origin-x vert-origin-y vert-adv-y units-per-em panose-1 stemv stemh
  cap-height x-height accent-height ascent descent widths bbox ideographic alphabetic mathematical hanging
  underline-position underline-thickness strikethrough-position strikethrough-thickness overline-position
  overline-thickness unicode unicode-range glyph-name orientation arabic-form u1 u2 g1 g2 k name slope`);

/** Attributes that take a style value, which may hold a link: url(…). */
const STYLE_ATTRIBUTES = words(`
  transform gradientTransform patternTransform transform-origin transform-box
  alignment-baseline baseline-shift clip clip-path clip-rule color color-interpolation color-interpolation-filters
  color-profile color-rendering cursor direction display dominant-baseline fill fill-opacity fill-rule filter
  flood-color flood-opacity font font-family font-feature-settings font-kerning font-size font-size-adjust
  font-stretch font-style font-variant font-variation-settings font-weight glyph-orientation-horizontal
  glyph-orientation-vertical image-rendering isolation kerning letter-spacing lighting-color line-height
  marker marker-end marker-mid marker-start mask mask-type mix-blend-mode opacity overflow paint-order
  pointer-events shape-rendering solid-color solid-opacity stop-color stop-opacity stroke stroke-dasharray
  stroke-dashoffset stroke-linecap stroke-linejoin stroke-miterlimit stroke-opacity stroke-width text-align
  text-anchor text-decoration text-indent text-overflow text-rendering text-transform unicode-bidi vector-effect
  visibility white-space word-spacing writing-mode
  values from to by`);

const ANIMATIONS = words('animate animateMotion animateTransform set');

const STYLE_FUNCTIONS = words(`
  rgb rgba hsl hsla hwb lab lch oklab oklch color color-mix icc-color var env calc min max clamp
  matrix matrix3d translate translatex translatey translatez translate3d scale scalex scaley scalez scale3d
  rotate rotatex rotatey rotatez rotate3d skew skewx skewy perspective
  blur brightness contrast drop-shadow grayscale hue-rotate invert opacity saturate sepia
  linear-gradient radial-gradient conic-gradient repeating-linear-gradient repeating-radial-gradient
  cubic-bezier steps linear path polygon circle ellipse inset rect xywh format local
  not is where has lang nth-child nth-last-child nth-of-type nth-last-of-type`);
const AT_RULES = words('media supports font-face keyframes -webkit-keyframes charset layer page');

export type CleanSvg =
  | { ok: true; bytes: Uint8Array }
  /** `unsafe`: it holds something that could act on a guest's phone. Otherwise the file is just damaged. */
  | { ok: false; unsafe: boolean; why: string };

class Refused extends Error {
  constructor(
    public why: string,
    public unsafe: boolean,
  ) {
    super(why);
  }
}
const unsafe = (why: string) => new Refused(why, true);
const broken = (why = 'is not a complete SVG file') => new Refused(why, false);

// ── Style values ─────────────────────────────────────────────────────────

const CSS_IDENT = /(?:[\w-]|[^\0-\x7f]|\\[0-9a-f]{1,6}\s?|\\[^\n0-9a-f])+/iy;
const unescapeCss = (text: string) =>
  text.replace(/\\(?:([0-9a-f]{1,6})\s?|([^]))/gi, (_, hex: string | undefined, char: string | undefined) => {
    if (!hex) return char!;
    const code = Number.parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\ufffd';
  });

/** Where the string or comment starting at `i` ends, or -1 when it does not. */
function skipQuoted(text: string, i: number): number {
  if (text.startsWith('/*', i)) {
    const end = text.indexOf('*/', i + 2);
    return end < 0 ? -1 : end + 2;
  }
  for (let j = i + 1; j < text.length; j++) {
    if (text[j] === '\\') j++;
    else if (/[\n\r\f]/.test(text[j]!)) return -1;
    else if (text[j] === text[i]) return j + 1;
  }
  return -1;
}
const opensQuoted = (text: string, i: number) => text[i] === '"' || text[i] === "'" || text.startsWith('/*', i);

const PLAIN_URL = /(?:[^\\()"'\s]|\\[^\n\r\f])*/y;
const URL_END = /(?:[^\\)]|\\[^])*\)/y;

/**
 * Where url(…) ends, given the position after its bracket, and the address in it.
 * The address is '' for one that browsers skip: they do so up to the next bracket without a backslash.
 */
function readUrl(text: string, from: number): { end: number; url: string } | undefined {
  let i = from;
  while (/\s/.test(text[i] ?? '')) i++;
  if (text[i] === '"' || text[i] === "'") {
    const close = skipQuoted(text, i);
    const end = close < 0 ? -1 : text.indexOf(')', close);
    if (end < 0 || text.slice(close, end).trim()) return undefined;
    return { end: end + 1, url: unescapeCss(text.slice(i + 1, close - 1)) };
  }
  PLAIN_URL.lastIndex = i;
  const url = PLAIN_URL.exec(text)![0];
  let end = i + url.length;
  while (/\s/.test(text[end] ?? '')) end++;
  if (text[end] === ')') return { end: end + 1, url: unescapeCss(url) };
  URL_END.lastIndex = i;
  const skipped = URL_END.exec(text)?.[0];
  return skipped === undefined ? undefined : { end: i + skipped.length, url: '' };
}

const INTERNAL_URL = /^(?:#|data:(?:image\/|font\/|application\/(?:x-)?(?:font|vnd\.ms-fontobject|octet-stream)))/i;

/** Whether a piece of CSS uses only known rules and functions, and links that stay inside the file. */
function styleIsSafe(text: string): boolean {
  let i = 0;
  while (i < text.length) {
    if (opensQuoted(text, i)) {
      i = skipQuoted(text, i);
      if (i < 0) return false;
      continue;
    }
    // Wherever it stands: browsers skip some things before a rule, such as "<!--".
    if (text[i] === '@') {
      CSS_IDENT.lastIndex = ++i;
      const rule = CSS_IDENT.exec(text)?.[0] ?? '';
      if (rule && !AT_RULES.has(unescapeCss(rule).toLowerCase())) return false;
      i += rule.length;
      continue;
    }
    CSS_IDENT.lastIndex = i;
    const ident = CSS_IDENT.exec(text)?.[0];
    if (!ident) {
      i++;
      continue;
    }
    i += ident.length;
    if (text[i] !== '(') continue;
    const name = unescapeCss(ident).toLowerCase();
    if (name === 'url') {
      const link = readUrl(text, i + 1);
      if (!link || !INTERNAL_URL.test(link.url)) return false;
      i = link.end;
    } else if (!STYLE_FUNCTIONS.has(name)) return false;
  }
  return true;
}

/** A stylesheet or a style attribute without the rules that are not allowed. */
function cleanCss(css: string): string {
  let out = '';
  let start = 0;
  let depth = 0;
  let i = 0;
  const flush = (end: number, delimiter: string): boolean => {
    const piece = css.slice(start, end);
    start = end + 1;
    const plain = piece.replace(/\/\*[^]*?\*\//g, ' ').trim();
    const at = plain.startsWith('@');
    const property = unescapeCss(/^([^:]*):/.exec(plain)?.[1] ?? '').trim().toLowerCase();
    const safe =
      styleIsSafe(piece) &&
      (delimiter === '{' || at || (property !== 'behavior' && property !== '-moz-binding'));
    // Without its opening line, the block that follows would mean something else.
    if (!safe && delimiter === '{') return false;
    // A lone semicolon would spoil the rule after it.
    if (safe) out += piece + delimiter;
    else if (delimiter === '}') out += delimiter;
    return true;
  };
  while (i < css.length) {
    if (opensQuoted(css, i)) {
      const end = skipQuoted(css, i);
      if (end < 0) return out;
      i = end;
      continue;
    }
    CSS_IDENT.lastIndex = i;
    const ident = CSS_IDENT.exec(css)?.[0];
    if (ident) {
      i += ident.length;
      if (css[i] !== '(' || unescapeCss(ident).toLowerCase() !== 'url') continue;
      const link = readUrl(css, i + 1);
      if (!link) return out;
      i = link.end;
      continue;
    }
    if (css[i] === '(') depth++;
    else if (css[i] === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0 && /[;{}]/.test(css[i]!) && !flush(i, css[i]!)) return '';
    i++;
  }
  if (depth === 0) flush(css.length, '');
  return out;
}

// ── XML ──────────────────────────────────────────────────────────────────

const NAME = /[A-Za-z_:\u00c0-\ufffd][\w:.\-\u00b7-\ufffd]*/y;
const NAMED: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

function decodeText(text: string): string {
  return text.replace(/&(?:#x([0-9a-f]+);|#([0-9]+);|(\w+);)?/gi, (all, hex?: string, dec?: string, name?: string) => {
    if (name) {
      if (NAMED[name]) return NAMED[name];
    } else if (hex || dec) {
      const code = Number.parseInt((hex ?? dec)!, hex ? 16 : 10);
      if (code === 9 || code === 10 || code === 13 || (code >= 32 && code <= 0x10ffff)) return String.fromCodePoint(code);
    }
    throw broken(`has a text code that means nothing in an SVG file (“${all}”)`);
  });
}
const encodeText = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** The first line of an XML file. Anything else there is refused: a browser might read another encoding from it. */
const DECLARATION =
  /^<\?xml\s+version\s*=\s*(["'])1\.\d\1(?:\s+encoding\s*=\s*(["'])([\w.-]+)\2)?(?:\s+standalone\s*=\s*(["'])(?:yes|no)\4)?\s*\?>/;
const SINGLE_BYTE = /^(?:utf-?8|(?:us-)?ascii|iso-8859-\d+|latin1|windows-125\d|koi8-[ru]|macintosh)$/i;

/** The text of the file. Browsers follow the encoding it declares, so that is what gets checked. */
function decodeFile(bytes: Uint8Array): { text: string; utf8: boolean } {
  let label = 'utf-8';
  if (bytes[0] === 0xff && bytes[1] === 0xfe) label = 'utf-16le';
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) label = 'utf-16be';
  else {
    const start = String.fromCharCode(...bytes.subarray(0, 1000));
    const declaration = /^[^<]*(<\?xml\s[^]*)/.exec(start)?.[1];
    const found = declaration && DECLARATION.exec(declaration);
    if (declaration && !found) throw broken('starts in a way this editor does not read');
    label = (found && found[3]) || label;
    if (!SINGLE_BYTE.test(label)) throw broken('uses a text encoding this editor does not read');
  }
  const text = new TextDecoder(label).decode(bytes);
  return { text, utf8: /^utf-?8$/i.test(label) && !text.includes('\ufffd') };
}

interface Attribute {
  raw: string;
  prefix: string;
  local: string;
  value: string;
}
interface Open {
  name: string;
  local: string;
  keep: boolean;
  spaces: Map<string, string>;
  /** The text of a <style>, and where its raw source starts in the output. */
  css?: { text: string; at: number };
}

const split = (name: string): [string, string] => {
  const at = name.indexOf(':');
  return at < 0 ? ['', name] : [name.slice(0, at), name.slice(at + 1)];
};

/** A kept attribute as it is written out, or '' to leave it out. */
function cleanAttribute(a: Attribute, element: string, space: string | undefined): string {
  if (a.prefix === 'xmlns' || (!a.prefix && a.local === 'xmlns')) return a.raw;
  if (a.prefix === 'xml') return a.local === 'space' || a.local === 'lang' ? a.raw : '';
  if (space !== undefined && space !== XLINK_NS) return '';
  if (a.local === 'href') {
    // Browsers ignore spaces and control characters around and inside a link's scheme.
    const link = [...a.value].filter((c) => c > ' ' && !(c >= '\x7f' && c <= '\x9f')).join('');
    if (/^(?:https?:)?[\\/]{2}/i.test(link)) throw unsafe(element === 'a' ? 'links to a website' : 'loads files from another website');
    if (link.startsWith('#')) return a.raw;
    // A picture inside a picture never runs scripts, whatever its format.
    return (element === 'image' || element === 'feImage') && /^data:image\/[\w.+-]+[;,]/i.test(link) ? a.raw : '';
  }
  if (space === XLINK_NS) return a.local === 'title' ? a.raw : '';
  if (a.local === 'style') {
    const css = cleanCss(a.value);
    return css === a.value ? a.raw : ` style="${encodeText(css)}"`;
  }
  if (STYLE_ATTRIBUTES.has(a.local)) return styleIsSafe(a.value) ? a.raw : '';
  return PLAIN_ATTRIBUTES.has(a.local) || /^(?:data|aria)-[\w.-]+$/.test(a.local) ? a.raw : '';
}

function cleanText(source: string, utf8: boolean): string {
  const text = source.replace(/^\s+/, '');
  let out = '';
  let i = 0;
  let sawRoot = false;
  const stack: Open[] = [];
  const top = () => stack[stack.length - 1];
  const upTo = (mark: string, from: number) => {
    const end = text.indexOf(mark, from);
    if (end < 0) throw broken();
    return end + mark.length;
  };
  const addText = (raw: string, value: string) => {
    const open = top();
    if (!open?.keep) return;
    if (open.css) open.css.text += value;
    out += raw;
  };
  const close = () => {
    const open = stack.pop()!;
    if (!open.keep) return;
    if (open.css) {
      const css = cleanCss(open.css.text);
      if (css !== open.css.text) out = out.slice(0, open.css.at) + encodeText(css);
    }
  };

  // eslint-disable-next-line no-control-regex
  if (/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/.test(text)) throw broken();

  while (i < text.length) {
    if (text[i] !== '<') {
      const end = text.indexOf('<', i) < 0 ? text.length : text.indexOf('<', i);
      const raw = text.slice(i, end);
      if (stack.length) addText(raw, decodeText(raw));
      else if (raw.trim()) throw broken();
      else out += raw;
      i = end;
    } else if (text.startsWith('<!--', i)) {
      const end = upTo('-->', i + 4);
      const raw = text.slice(i, end);
      if ((!stack.length || top()!.keep) && !raw.slice(4, -3).includes('--') && !raw.endsWith('--->')) out += raw;
      i = end;
    } else if (text.startsWith('<![CDATA[', i)) {
      if (!stack.length) throw broken();
      const end = upTo(']]>', i);
      addText(text.slice(i, end), text.slice(i + 9, end - 3));
      i = end;
    } else if (text.startsWith('<?', i)) {
      const end = upTo('?>', i);
      // Other instructions can pull in a stylesheet that rewrites the page.
      if (i === 0 && /^<\?xml\s/.test(text) && utf8) out += text.slice(i, end);
      i = end;
    } else if (text.startsWith('<!DOCTYPE', i) && !sawRoot) {
      // Left out: it is not needed, and can give any element a script by default.
      let j = i + 9;
      let inside = false;
      for (; j < text.length && (inside || text[j] !== '>'); j++) {
        if (inside && text.startsWith('<!--', j)) j = upTo('-->', j + 4) - 1;
        else if (inside && /^<!ENTITY/i.test(text.slice(j, j + 8))) throw unsafe('contains XML entities');
        else if (text[j] === '"' || text[j] === "'") j = upTo(text[j]!, j + 1) - 1;
        else if (text[j] === '[') inside = true;
        else if (text[j] === ']') inside = false;
      }
      if (j >= text.length) throw broken();
      i = j + 1;
    } else if (text.startsWith('</', i)) {
      const end = upTo('>', i);
      const open = top();
      if (!open || text.slice(i + 2, end - 1).trimEnd() !== open.name) throw broken();
      close();
      if (open.keep) out += text.slice(i, end);
      i = end;
    } else {
      i = readTag(i);
    }
  }
  if (!sawRoot || stack.length) throw broken();
  return out;

  function readTag(from: number): number {
    if (sawRoot && !stack.length) throw broken();
    const readName = (at: number) => {
      NAME.lastIndex = at;
      const name = NAME.exec(text)?.[0];
      if (!name) throw broken();
      return name;
    };
    const name = readName(from + 1);
    const [prefix, local] = split(name);
    const attributes: Attribute[] = [];
    const seen = new Set<string>();
    let j = from + 1 + name.length;
    let end = 0;
    while (!end) {
      const start = j;
      while (/[ \t\r\n]/.test(text[j] ?? '')) j++;
      if (text[j] === '>') end = j + 1;
      else if (text.startsWith('/>', j)) end = j + 2;
      else {
        if (j === start) throw broken();
        const key = readName(j);
        const equals = /\s*=\s*/y;
        equals.lastIndex = j + key.length;
        const eq = equals.exec(text)?.[0];
        const quote = eq === undefined ? '' : text[j + key.length + eq.length];
        if (eq === undefined || (quote !== '"' && quote !== "'") || seen.has(key)) throw broken();
        const valueAt = j + key.length + eq.length + 1;
        const valueEnd = upTo(quote, valueAt) - 1;
        const rawValue = text.slice(valueAt, valueEnd);
        if (rawValue.includes('<')) throw broken();
        seen.add(key);
        const [p, l] = split(key);
        attributes.push({ raw: text.slice(start, valueEnd + 1), prefix: p, local: l, value: decodeText(rawValue) });
        j = valueEnd + 1;
      }
    }
    const selfClosing = text[end - 2] === '/' && end - 2 >= j;

    const spaces = new Map(top()?.spaces ?? [['xml', XML_NS]]);
    for (const a of attributes) {
      if (a.prefix === 'xmlns') spaces.set(a.local, a.value);
      else if (!a.prefix && a.local === 'xmlns') spaces.set('', a.value);
    }
    // Pasted SVG code often lacks these two; without them no browser draws the file.
    let declared = '';
    if (!sawRoot) {
      if (!prefix && !spaces.has('')) {
        spaces.set('', SVG_NS);
        declared += ` xmlns="${SVG_NS}"`;
      }
      if (!spaces.has('xlink')) {
        spaces.set('xlink', XLINK_NS);
        if (/\sxlink:/.test(text) && !/\sxmlns:xlink\s*=/.test(text)) declared += ` xmlns:xlink="${XLINK_NS}"`;
      }
    }

    // By their name alone, whatever prefix, namespace or capitals they hide behind.
    const lower = local.toLowerCase();
    if (lower === 'script' || lower === 'handler' || lower === 'listener') throw unsafe('contains a script');
    if (lower === 'foreignobject') throw unsafe('contains embedded HTML');
    for (const a of attributes) {
      if (!a.prefix && /^on[a-z]/i.test(a.local)) throw unsafe('contains event handlers');
      if (/^(?:href|from|to|by|values)$/.test(a.local) && /(?:java|vb)script:/i.test(a.value.replace(/[\0-\x20\x7f-\x9f]/g, ''))) {
        throw unsafe('contains a javascript: link');
      }
    }

    const isSvg = spaces.get(prefix) === SVG_NS;
    if (!sawRoot && !(isSvg && local === 'svg')) throw broken('is not an SVG picture');
    sawRoot = true;
    const target = attributes.find((a) => !a.prefix && a.local === 'attributeName')?.value.trim();
    const keep =
      (top()?.keep ?? true) &&
      !top()?.css &&
      isSvg &&
      ELEMENTS.has(local) &&
      // An animation may only change what could have been written directly.
      !(ANIMATIONS.has(local) && target !== undefined && !STYLE_ATTRIBUTES.has(target) && !PLAIN_ATTRIBUTES.has(target));

    if (keep) {
      const kept = attributes.map((a) => cleanAttribute(a, local, a.prefix ? (spaces.get(a.prefix) ?? '') : undefined));
      const same = !declared && kept.every((raw, n) => raw === attributes[n]!.raw);
      out += same ? text.slice(from, end) : `<${name}${declared}${kept.join('')}${selfClosing ? '/>' : '>'}`;
    }
    const open: Open = { name, local, keep, spaces };
    if (keep && local === 'style') open.css = { text: '', at: out.length };
    if (!selfClosing) stack.push(open);
    return end;
  }
}

/** The logo with everything that is not a drawing left out, or why it cannot be used. */
export function cleanSvg(bytes: Uint8Array): CleanSvg {
  try {
    const { text, utf8 } = decodeFile(bytes);
    const clean = cleanText(text, utf8);
    return { ok: true, bytes: utf8 && clean === text ? bytes : new TextEncoder().encode(clean) };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, unsafe: error.unsafe, why: error.why };
    throw error;
  }
}

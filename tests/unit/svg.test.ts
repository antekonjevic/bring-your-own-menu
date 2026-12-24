// SVG logos: what gets through, what is refused, and that an upload and an
// imported zip follow the same rule (src/core/svg.ts).
import { strFromU8, strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readBundle } from '../../src/core/bundle';
import { cleanSvg } from '../../src/core/svg';
import { example, minimal } from './helpers';

const NS = 'xmlns="http://www.w3.org/2000/svg"';
const XLINK = 'xmlns:xlink="http://www.w3.org/1999/xlink"';

function clean(svg: string | Uint8Array): string {
  const result = cleanSvg(typeof svg === 'string' ? strToU8(svg) : svg);
  if (!result.ok) throw new Error(result.why);
  return strFromU8(result.bytes);
}
const verdict = (svg: string | Uint8Array) => cleanSvg(typeof svg === 'string' ? strToU8(svg) : svg);

/** As the drawing programs write them, shortened. */
const ILLUSTRATOR = `<?xml version="1.0" encoding="utf-8"?>
<!-- Generator: Adobe Illustrator 28.0.0, SVG Export Plug-In . SVG Version: 6.00 Build 0)  -->
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg version="1.1" id="Layer_1" ${NS} ${XLINK} x="0px" y="0px" viewBox="0 0 200 80" style="enable-background:new 0 0 200 80;" xml:space="preserve">
<style type="text/css">
	.st0{fill:#8E1F2C;}
	.st1{clip-path:url(#SVGID_2_);fill:url(#SVGID_1_);font-family:'MyriadPro-Regular';}
</style>
<linearGradient id="SVGID_1_" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="200" y2="0"><stop offset="0" style="stop-color:#FFFFFF"/><stop offset="1" style="stop-color:#000"/></linearGradient>
<g><defs><rect id="SVGID_3_" width="200" height="80"/></defs><clipPath id="SVGID_2_"><use xlink:href="#SVGID_3_" style="overflow:visible;"/></clipPath>
<path class="st1" d="M10,10h50v50H10V10z"/><text transform="matrix(1 0 0 1 70 40)" class="st0">Bar &amp; Grill</text></g>
</svg>`;
const INKSCAPE = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg width="50mm" height="20mm" viewBox="0 0 50 20" version="1.1" id="svg5" inkscape:version="1.3 (0e150ed, 2023-07-21)" sodipodi:docname="logo.svg"
   xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
   ${NS} xmlns:svg="http://www.w3.org/2000/svg" xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <sodipodi:namedview id="namedview7" pagecolor="#ffffff" inkscape:document-units="mm"><inkscape:grid type="xygrid" /></sodipodi:namedview>
  <metadata><rdf:RDF><dc:format>image/svg+xml</dc:format></rdf:RDF></metadata>
  <g inkscape:label="Layer 1" inkscape:groupmode="layer" id="layer1">
    <path style="fill:#1c7547;fill-opacity:1;stroke:none;-inkscape-stroke:none" d="m 1,1 h 20 v 10 z" sodipodi:nodetypes="cccc" id="p1" />
    <text style="font-size:4px;-inkscape-font-specification:'sans-serif, Normal'" x="5" y="15"><tspan sodipodi:role="line">Konoba</tspan></text>
  </g>
</svg>`;
const FIGMA = `<svg width="120" height="40" viewBox="0 0 120 40" fill="none" ${NS} ${XLINK}>
<g clip-path="url(#clip0_1_2)" filter="url(#filter0_d_1_2)"><rect width="40" height="40" rx="8" fill="url(#pattern0_1_2)"/><path fill-rule="evenodd" clip-rule="evenodd" d="M50 10H110V30H50V10Z" fill="url(#paint0_linear)"/></g>
<defs><filter id="filter0_d_1_2" x="0" y="0" width="60" height="60" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feFlood flood-opacity="0" result="BackgroundImageFix"/><feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"/><feOffset dy="4"/><feGaussianBlur stdDeviation="2"/><feBlend mode="normal" in2="BackgroundImageFix"/></filter>
<pattern id="pattern0_1_2" patternContentUnits="objectBoundingBox" width="1" height="1"><use xlink:href="#image0_1_2" transform="scale(0.01)"/></pattern>
<linearGradient id="paint0_linear" x1="50" y1="10" x2="110" y2="30" gradientUnits="userSpaceOnUse"><stop stop-color="#D4AF6A"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
<clipPath id="clip0_1_2"><rect width="120" height="40" fill="white"/></clipPath>
<image id="image0_1_2" width="100" height="100" preserveAspectRatio="none" xlink:href="data:image/png;base64,iVBORw0KGgo="/></defs>
</svg>
`;

describe('ordinary logos', () => {
  it('keeps a Figma logo and the example logo byte for byte', () => {
    expect(clean(FIGMA)).toBe(FIGMA);
    const logo = example('konoba').files.get('assets/logo.svg')!;
    expect(verdict(logo)).toEqual({ ok: true, bytes: logo });
  });

  it('keeps an Illustrator logo as it is, but for its DOCTYPE', () => {
    expect(clean(ILLUSTRATOR)).toBe(ILLUSTRATOR.replace(/<!DOCTYPE[^>]*>/, ''));
  });

  it("keeps the drawing of an Inkscape logo, without Inkscape's own data", () => {
    const out = clean(INKSCAPE);
    expect(out).toContain(`style="fill:#1c7547;fill-opacity:1;stroke:none;-inkscape-stroke:none" d="m 1,1 h 20 v 10 z" id="p1"/>`);
    expect(out).toContain('<tspan>Konoba</tspan>');
    expect(out).not.toMatch(/sodipodi:|inkscape:(?!\/)|rdf:RDF|<metadata/);
  });

  it('gives the same result when cleaned twice', () => {
    for (const svg of [ILLUSTRATOR, INKSCAPE, FIGMA]) expect(clean(clean(svg))).toBe(clean(svg));
  });

  it.each([
    ['a long comment before <svg', `<!-- ${'x'.repeat(5000)} --><svg ${NS}><path d="M0 0"/></svg>`],
    ['an <svg:svg> root', `<svg:svg xmlns:svg="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><svg:path d="M0 0"/></svg:svg>`],
  ])('takes %s, on upload and from a zip', (_, svg) => {
    expect(clean(svg)).toBe(svg);
    expect(strFromU8(open(svg).files.get('assets/logo.svg')!)).toBe(svg);
  });

  it('adds the namespaces pasted SVG code lacks, since browsers draw nothing without them', () => {
    expect(clean('<svg><use xlink:href="#a"/></svg>')).toBe(`<svg ${NS} ${XLINK}><use xlink:href="#a"/></svg>`);
  });

  it('reads UTF-16 and Latin-1 files and stores them as UTF-8', () => {
    const svg = `<svg ${NS}><title>Café</title></svg>`;
    const utf16 = new Uint8Array([0xff, 0xfe, ...[...svg].flatMap((c) => [c.charCodeAt(0), 0])]);
    expect(clean(utf16)).toBe(svg);
    const latin1 = Uint8Array.from(`<?xml version="1.0" encoding="iso-8859-1"?>${svg}`, (c) => c.charCodeAt(0));
    expect(clean(latin1)).toBe(svg);
  });
});

describe('scripts', () => {
  it.each([
    ['a plain script', `<svg ${NS}><script>alert(1)</script></svg>`, /a script/],
    ['a script with a namespace prefix', `<svg ${NS} xmlns:x="http://www.w3.org/2000/svg"><x:script>alert(1)</x:script></svg>`, /a script/],
    ['an XHTML script', `<svg ${NS}><h:script xmlns:h="http://www.w3.org/1999/xhtml">alert(1)</h:script></svg>`, /a script/],
    ['a script inside metadata', `<svg ${NS}><metadata><script>alert(1)</script></metadata></svg>`, /a script/],
    ['a script in capitals', `<svg ${NS}><SCRIPT>alert(1)</SCRIPT></svg>`, /a script/],
    ['a self-closing script', `<svg ${NS}><script\nhref="data:text/javascript,alert(1)"/></svg>`, /a script/],
    ['an event handler', `<svg ${NS} onload="alert(1)"/>`, /event handlers/],
    ['an event handler after a slash-like value', `<svg ${NS} id="/"\tonload = 'alert(1)'/>`, /event handlers/],
    ['a javascript: link', `<svg ${NS}><a href="javascript:alert(1)"><path/></a></svg>`, /javascript: link/],
    ['a javascript: link in code numbers', `<svg ${NS} ${XLINK}><a xlink:href="&#106;ava&#x73;cript&#58;alert(1)"><path/></a></svg>`, /javascript: link/],
    ['a javascript: link with breaks', `<svg ${NS}><a href=" java&#10;script&#9;:alert(1)"><path/></a></svg>`, /javascript: link/],
    ['a javascript: link under another prefix', `<svg ${NS} xmlns:q="http://www.w3.org/1999/xlink"><a q:href="JavaScript:alert(1)"><path/></a></svg>`, /javascript: link/],
    ['a javascript: link set by an animation', `<svg ${NS}><a><animate attributeName="href" values="#a;javascript:alert(1)"/></a></svg>`, /javascript: link/],
    ['embedded HTML', `<svg ${NS}><foreignObject><p/></foreignObject></svg>`, /embedded HTML/],
    ['embedded HTML with a prefix', `<svg ${NS} xmlns:x="http://www.w3.org/2000/svg"><x:foreignObject/></svg>`, /embedded HTML/],
    ['entities', `<!DOCTYPE svg [<!ENTITY a "<script>alert(1)</script>">]><svg ${NS}>&a;</svg>`, /XML entities/],
    ['a link to a website', `<svg ${NS}><a href="https://bar.example/"><path/></a></svg>`, /links to a website/],
    ['a picture from another website', `<svg ${NS}><image href="https://evil.example/x.png"/></svg>`, /another website/],
  ])('refuses %s, on upload and in a zip', (_, svg, why) => {
    const result = verdict(svg);
    expect(result).toMatchObject({ ok: false, unsafe: true });
    expect(result.ok ? '' : result.why).toMatch(why);
    expect(() => open(svg)).toThrowError(why);
  });

  it.each([
    ['a stylesheet instruction', `<?xml-stylesheet type="text/xsl" href="#x"?><svg ${NS}><path d="M0 0"/></svg>`],
    ['a handler given by a DOCTYPE', `<!DOCTYPE svg [<!ATTLIST svg onload CDATA "alert(1)"> <!-- ]> -->]><svg ${NS}><path d="M0 0"/></svg>`],
    ['unknown elements', `<svg ${NS}><iframe src="x.html"/><h:iframe xmlns:h="http://www.w3.org/1999/xhtml" srcdoc="x"/><path d="M0 0"/></svg>`],
    ['unknown attributes', `<svg ${NS} xml:base="//evil.example/"><path d="M0 0" formaction="x"/></svg>`],
    ['an animated link', `<svg ${NS}><set attributeName="xlink:href" to="data:text/html,x"/><path d="M0 0"/></svg>`],
    ['data: links that are not pictures', `<svg ${NS}><a href="data:text/html,x"/><path d="M0 0"/></svg>`],
  ])('leaves out %s', (_, svg) => {
    const out = clean(svg);
    expect(out).toContain('<path d="M0 0"/>');
    expect(out).not.toMatch(/stylesheet|DOCTYPE|alert|iframe|base|formaction|<set|data:/);
  });
});

describe('styles', () => {
  const css = (text: string) => /<style>([^]*)<\/style>/.exec(clean(`<svg ${NS}><style>${text}</style></svg>`))![1]!;

  it('keeps ordinary rules, embedded fonts and CDATA', () => {
    for (const text of [
      '.a{fill:#fff;filter:url(#f)} @media (min-width:10px){.a{fill:rgb(1 2 3)}}',
      "@font-face{font-family:'X;}';src:url(data:font/woff2;base64,AAAA) format('woff2')}",
      '<![CDATA[ .a > .b{fill:red} ]]>',
      '/* a; b { */ .a{transform:rotate(3deg)}',
    ]) {
      expect(css(text)).toBe(text);
    }
  });

  it.each([
    ['@import "https://evil.example/x.css"; .a{fill:red}', ' .a{fill:red}'],
    ['@\\69mport url(//evil.example); .a{fill:red}', ' .a{fill:red}'],
    ['@im<![CDATA[port "x";]]>.a{fill:red}', '.a{fill:red}'],
    ['.a{fill:red;background:url(https://evil.example/x)}', '.a{fill:red;}'],
    ['.a{background:u\\72l(//evil.example/x);fill:red}', '.a{fill:red}'],
    ['.a{background:URL( "//evil.example/;}" );fill:red}', '.a{fill:red}'],
    ['.a{background:image-set("//evil.example/x" 1x);fill:red}', '.a{fill:red}'],
    ['.a{width:expression(alert(1));fill:red}', '.a{fill:red}'],
    ['.a{-moz-binding:url(#x);fill:red}', '.a{fill:red}'],
    ['&lt;!-- @import "http://evil.example/x.css"; .a{fill:red}', ' .a{fill:red}'],
    ['--&gt;@import "http://evil.example/x.css"; .a{fill:red}', ' .a{fill:red}'],
    ['.a{fill:red;mask:url(#a\\)") ;background:url(http://evil.example/x.png);x:"}', '.a{fill:red;'],
    ['.a{mask:u\\72l(#a\\)") ;background:url(http://evil.example/x.png);x:"}', '.a{'],
    ['.a{mask:url(#a b);fill:red}', '.a{fill:red}'],
  ])('takes %s out', (before, after) => {
    expect(css(before)).toBe(after);
  });

  it('checks style attributes and attributes that take a style value', () => {
    expect(clean(`<svg ${NS}><path style="fill:red;mask:url('https://evil.example/#m')" fill="url(//evil.example/#x)" stroke="url(#ok)"/></svg>`)).toBe(
      `<svg ${NS}><path style="fill:red;" stroke="url(#ok)"/></svg>`,
    );
  });
});

function open(svg: string) {
  const menu = { ...minimal(), venue: { name: 'Test Bar', logo: 'assets/logo.svg' } };
  return readBundle(zipSync({ 'menu.json': strToU8(JSON.stringify(menu)), 'assets/logo.svg': strToU8(svg) }));
}

describe('the encoding a file declares', () => {
  // For a browser that reads this as GBK, "€]" is one letter: the comment never starts and the script runs.
  const hidden = `<svg ${NS}><desc><![CDATA[€]]><!--]]></desc><script>alert(1)</script><desc><![CDATA[--><![CDATA[]]></desc></svg>`;
  it.each([
    `<?xml version="1.0"${' '.repeat(300)}encoding="gbk"?>`,
    `<?xml version="1.0"${' '.repeat(3000)}encoding="gbk"?>`,
    `<?xml version="1.0" encoding = 'gb18030'?>`,
    `<?xml version='1.0" encoding="utf-8"' encoding="gbk"?>`,
    `<?xml version="1.0" encoding="utf-8" encoding="gbk"?>`,
    `<?xml version="1.0" standalone="yes" encoding="gbk"?>`,
  ])('refuses %j', (declaration) => {
    expect(verdict(declaration + hidden)).toMatchObject({ ok: false });
  });

  it('is never written out unless it is UTF-8, which every cleaned file is', () => {
    expect(clean(`<?xml version="1.0" encoding="ascii"?><svg ${NS}/>`)).toBe(`<svg ${NS}/>`);
    expect(clean(`<?xml version="1.0" encoding="UTF-8" standalone="no"?><svg ${NS}/>`)).toContain('encoding="UTF-8"');
  });
});

describe('damaged files', () => {
  it.each(['', 'hello', '<svg', `<svg ${NS}><g></svg>`, `<svg ${NS} id=a/>`, `<svg ${NS}><title>Bar & Grill</title></svg>`, '<html><svg/></html>', `<svg ${NS}/><svg ${NS}/>`])(
    'refuses %j as a logo, without calling it unsafe',
    (svg) => {
      expect(verdict(svg)).toMatchObject({ ok: false, unsafe: false });
    },
  );

  it('never keep a zip that opened before from opening: the menu opens without the picture, and says so', () => {
    const { menu, files, notes } = open(`<svg ${NS}><title>Bar & Grill</title></svg>`);
    expect(menu).toEqual(minimal());
    expect(files.size).toBe(0);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain('assets/logo.svg');
  });
});

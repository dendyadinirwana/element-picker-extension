const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeTokenValue,
  slugifyTokenName,
  dedupeTokens,
  escapeCssValue,
  limitTokens,
  prepareTokens,
  toCssVariables,
  toTailwindConfig,
  toJsonTokens,
  toScssVariables,
  toW3cTokens,
  toAiMarkdown
} = require('../lib/design-tokens.js');

test('normalizeTokenValue: handles edge cases and nullish inputs', () => {
  assert.equal(normalizeTokenValue(null), '');
  assert.equal(normalizeTokenValue(undefined), '');
  assert.equal(normalizeTokenValue(''), '');
  assert.equal(normalizeTokenValue('   '), '');
  assert.equal(normalizeTokenValue(16, 'spacing'), '16px');
  assert.equal(normalizeTokenValue(0, 'spacing'), '0px');
});

test('normalizeTokenValue: color normalization', () => {
  // Hex uppercase to lowercase
  assert.equal(normalizeTokenValue('#FFFFFF', 'color'), '#ffffff');
  // 3-digit hex expanded to 6-digit hex
  assert.equal(normalizeTokenValue('#FFF', 'color'), '#ffffff');
  assert.equal(normalizeTokenValue('#abc', 'color'), '#aabbcc');
  // RGB to hex matching
  assert.equal(normalizeTokenValue('rgb(255, 255, 255)', 'color'), '#ffffff');
  assert.equal(normalizeTokenValue('rgb(0, 0, 0)', 'color'), '#000000');
  // RGBA opaque to hex
  assert.equal(normalizeTokenValue('rgba(255, 255, 255, 1)', 'color'), '#ffffff');
  // RGBA transparent
  assert.equal(normalizeTokenValue('rgba(0, 0, 0, 0)', 'color'), 'transparent');
  assert.equal(normalizeTokenValue('transparent', 'color'), 'transparent');
  // RGBA semi-transparent preserved cleanly
  assert.equal(normalizeTokenValue('rgba(255, 0, 0, 0.5)', 'color'), 'rgba(255, 0, 0, 0.5)');
});

test('normalizeTokenValue: dimension and spacing normalization', () => {
  assert.equal(normalizeTokenValue('  16.0px  ', 'spacing'), '16px');
  assert.equal(normalizeTokenValue('24.50px', 'dimension'), '24.5px');
  assert.equal(normalizeTokenValue('0px', 'spacing'), '0px');
  assert.equal(normalizeTokenValue('1.5rem', 'font-size'), '1.5rem');
});

test('normalizeTokenValue: font family and string whitespace cleanup', () => {
  assert.equal(
    normalizeTokenValue("  'Inter' ,   sans-serif  ", 'font-family'),
    "'Inter', sans-serif"
  );
});

test('slugifyTokenName: stable slug generation and normalization', () => {
  assert.equal(slugifyTokenName('Primary Blue'), 'primary-blue');
  assert.equal(slugifyTokenName('Button / Background Color'), 'button-background-color');
  assert.equal(slugifyTokenName('--custom-accent'), 'custom-accent');
  assert.equal(slugifyTokenName('padding__top--large'), 'padding-top-large');
  assert.equal(slugifyTokenName(''), 'token');
  assert.equal(slugifyTokenName('$$$'), 'token');
});

test('slugifyTokenName: prefix handling', () => {
  assert.equal(slugifyTokenName('primary', 'color'), 'color-primary');
  assert.equal(slugifyTokenName('color-primary', 'color'), 'color-primary');
  assert.equal(slugifyTokenName('16', 'spacing'), 'spacing-16');
  assert.equal(slugifyTokenName('large', ''), 'large');
});

test('dedupeTokens: deduplicates by category + normalized value', () => {
  const input = [
    { name: 'white', category: 'color', value: '#FFFFFF', count: 1 },
    { name: 'light', category: 'color', value: '#fff', count: 2 },
    { name: 'pure-white', category: 'color', value: 'rgb(255, 255, 255)', count: 3 },
    { name: 'dark', category: 'color', value: '#000000', count: 1 },
    { name: 'gutter', category: 'spacing', value: '16px', count: 1 },
    { name: 'card-pad', category: 'spacing', value: '16.0px', count: 1 }
  ];

  const result = dedupeTokens(input);

  // 4 unique tokens: 2 colors (#ffffff, #000000), 1 spacing (16px)
  assert.equal(result.length, 3);
  assert.equal(result[0].normalizedValue, '#ffffff');
  assert.equal(result[0].count, 6); // 1 + 2 + 3
  assert.equal(result[1].normalizedValue, '#000000');
  assert.equal(result[1].count, 1);
  assert.equal(result[2].normalizedValue, '16px');
  assert.equal(result[2].count, 2); // 1 + 1
});

test('dedupeTokens: collision suffixing for distinct values with identical slugs', () => {
  const input = [
    { name: 'accent', category: 'color', value: '#111111' },
    { name: 'accent', category: 'color', value: '#222222' },
    { name: 'accent', category: 'color', value: '#333333' }
  ];

  const result = dedupeTokens(input);

  assert.equal(result.length, 3);
  assert.equal(result[0].slug, 'accent');
  assert.equal(result[1].slug, 'accent-2');
  assert.equal(result[2].slug, 'accent-3');
});

test('dedupeTokens: handles empty and malformed input', () => {
  assert.deepEqual(dedupeTokens(null), []);
  assert.deepEqual(dedupeTokens(undefined), []);
  assert.deepEqual(dedupeTokens([]), []);
  assert.deepEqual(dedupeTokens([null, undefined, {}]), []);
});

test('escapeCssValue: escapes CSS delimiters, brackets, comments, and HTML tags', () => {
  // Semicolon injection
  const semi = escapeCssValue('red; background: blue');
  assert.ok(!semi.includes(';'), 'semicolon should be neutralized');
  assert.ok(semi.includes('\\3b ') || semi.includes('\\;'));

  // Curly brackets
  const curly = escapeCssValue('red } body { display: none; }');
  assert.ok(!curly.includes('}'));
  assert.ok(!curly.includes('{'));

  // Comment breakout
  const comment = escapeCssValue('/* comment */ red');
  assert.ok(!comment.includes('/*'));
  assert.ok(!comment.includes('*/'));

  // HTML style breakout
  const html = escapeCssValue('red</style><script>alert(1)</script>');
  assert.ok(!html.includes('</style>'));
  assert.ok(!html.includes('<script>'));

  // Nullish and normal strings
  assert.equal(escapeCssValue(null), '');
  assert.equal(escapeCssValue(undefined), '');
  assert.equal(escapeCssValue('16px'), '16px');
  assert.equal(escapeCssValue('"Inter", sans-serif'), '"Inter", sans-serif');
});

test('normalizeTokenValue: normalizes fractional dimensions and font-size consistently', () => {
  assert.equal(normalizeTokenValue('.5rem', 'spacing'), '0.5rem');
  assert.equal(normalizeTokenValue('-.25px', 'dimension'), '-0.25px');
  assert.equal(normalizeTokenValue(16, 'font-size'), '16px');
  assert.equal(normalizeTokenValue('16', 'font-size'), '16px');
  assert.equal(normalizeTokenValue(Number.NaN, 'spacing'), '');
  assert.equal(normalizeTokenValue(Number.POSITIVE_INFINITY, 'spacing'), '');
});

test('dedupeTokens: preserves input and merges selector metadata', () => {
  const input = [
    { name: 'white', category: 'color', value: '#fff', selectors: ['.first'], selector: '.first' },
    { name: 'white', category: 'color', value: '#ffffff', selectors: ['.second'], selector: '.third' }
  ];
  const before = structuredClone(input);

  const result = dedupeTokens(input);

  assert.deepEqual(input, before, 'caller input must not be mutated');
  assert.deepEqual(result[0].selectors, ['.first', '.second', '.third']);
});

test('limitTokens: bounds token list and triggers onTruncate callback', () => {
  const tokens = Array.from({ length: 50 }, (_, i) => ({
    name: `token-${i}`,
    value: `${i}px`,
    category: 'spacing'
  }));

  let callbackPayload = null;
  const limited = limitTokens(tokens, 20, (info) => {
    callbackPayload = info;
  });

  assert.equal(limited.length, 20);
  assert.equal(limited[0].name, 'token-0');
  assert.equal(limited[19].name, 'token-19');
  assert.notEqual(limited, tokens, 'should return a new array copy');
  assert.deepEqual(callbackPayload, {
    total: 50,
    limit: 20,
    truncatedCount: 30
  });

  // Does not truncate when length <= maxTokens
  let notCalled = false;
  const underLimit = limitTokens(tokens.slice(0, 10), 20, () => {
    notCalled = true;
  });
  assert.equal(underLimit.length, 10);
  assert.equal(notCalled, false);

  // Handles edge cases
  assert.deepEqual(limitTokens(null), []);
  assert.deepEqual(limitTokens(undefined), []);
  assert.deepEqual(limitTokens('not-an-array'), []);
});

const sampleTokens = [
  { name: 'primary', slug: 'color-primary', category: 'color', value: '#1e40af', normalizedValue: '#1e40af', count: 5 },
  { name: 'white', slug: 'color-white', category: 'colors', value: '#ffffff', normalizedValue: '#ffffff', count: 2 },
  { name: 'heading', slug: 'font-heading', category: 'font-family', value: 'Inter, sans-serif', normalizedValue: 'Inter, sans-serif', count: 3 },
  { name: 'code', slug: 'font-code', category: 'fonts', value: 'monospace', normalizedValue: 'monospace', count: 1 },
  { name: 'spacing-md', slug: 'dimensions-spacing-md', category: 'spacing', value: '16px', normalizedValue: '16px', count: 4 },
  { name: 'radius-sm', slug: 'dimensions-radius-sm', category: 'radius', value: '4px', normalizedValue: '4px', count: 2 },
  { name: 'font-lg', slug: 'dimensions-font-lg', category: 'font-size', value: '18px', normalizedValue: '18px', count: 1 }
];

test('toCssVariables: formats tokens as valid CSS custom properties with deterministic order', () => {
  const css = toCssVariables(sampleTokens);
  assert.ok(css.startsWith(':root {\n'), 'should wrap in :root by default');
  assert.ok(css.endsWith('}\n'), 'should close with brace and newline');
  assert.ok(css.includes('--color-primary: #1e40af;'));
  assert.ok(css.includes('--color-white: #ffffff;'));
  assert.ok(css.includes('--font-heading: Inter, sans-serif;') || css.includes('--font-heading: "Inter, sans-serif";'));
  assert.ok(css.includes('--dimensions-spacing-md: 16px;'));
  assert.ok(css.includes('--dimensions-radius-sm: 4px;'));
  assert.ok(css.includes('--dimensions-font-lg: 18px;'));

  // Custom selector
  const themed = toCssVariables(sampleTokens, { selector: '.dark-theme' });
  assert.ok(themed.startsWith('.dark-theme {\n'));
});

test('toCssVariables: handles empty, null, and undefined inputs', () => {
  assert.equal(toCssVariables([]), ':root {\n}\n');
  assert.equal(toCssVariables(null), ':root {\n}\n');
  assert.equal(toCssVariables(undefined), ':root {\n}\n');
  assert.equal(toCssVariables([], { selector: '[data-theme="custom"]' }), '[data-theme="custom"] {\n}\n');
});

test('toScssVariables: formats tokens as SCSS variables with deterministic order', () => {
  const scss = toScssVariables(sampleTokens);
  assert.ok(scss.includes('$color-primary: #1e40af;'));
  assert.ok(scss.includes('$color-white: #ffffff;'));
  assert.ok(scss.includes('$font-heading: Inter, sans-serif;') || scss.includes('$font-heading: "Inter, sans-serif";'));
  assert.ok(scss.includes('$dimensions-spacing-md: 16px;'));
  assert.ok(scss.endsWith('\n'));
});

test('toScssVariables: handles empty input gracefully', () => {
  assert.equal(toScssVariables([]), '');
  assert.equal(toScssVariables(null), '');
  assert.equal(toScssVariables(undefined), '');
});

test('toTailwindConfig: generates valid tailwind module.exports configuration with mapped categories', () => {
  const config = toTailwindConfig(sampleTokens);
  assert.ok(config.includes('module.exports = {'));
  assert.ok(config.includes('theme: {'));
  assert.ok(config.includes('extend: {'));
  assert.ok(config.includes('colors: {'));
  assert.ok(config.includes('fontFamily: {'));
  assert.ok(config.includes('spacing: {'));
  assert.ok(config.includes('borderRadius: {'));
  assert.ok(config.includes('fontSize: {'));
  assert.ok(config.includes('#1e40af'));
  assert.ok(config.includes('16px'));

  // Empty input produces valid config structure
  const emptyConfig = toTailwindConfig([]);
  assert.ok(emptyConfig.includes('module.exports = {'));
  assert.ok(emptyConfig.includes('theme: {'));
});

test('toJsonTokens: produces valid JSON with color, fontFamily, and dimensions mapping', () => {
  const jsonStr = toJsonTokens(sampleTokens);
  const parsed = JSON.parse(jsonStr);

  assert.ok(parsed.color, 'should have color category');
  assert.ok(parsed.fontFamily, 'should have fontFamily category');
  assert.ok(parsed.dimensions, 'should have dimensions category');

  // Exact values
  assert.equal(parsed.color['primary'], '#1e40af');
  assert.equal(parsed.color['white'], '#ffffff');
  assert.equal(parsed.fontFamily['heading'], 'Inter, sans-serif');
  assert.equal(parsed.dimensions['spacing-md'], '16px');
  assert.equal(parsed.dimensions['radius-sm'], '4px');
  assert.equal(parsed.dimensions['font-lg'], '18px');

  // Empty tokens
  const emptyParsed = JSON.parse(toJsonTokens([]));
  assert.deepEqual(emptyParsed, {
    color: {},
    fontFamily: {},
    dimensions: {}
  });
});

test('toW3cTokens: produces valid W3C Design Tokens JSON format with $value and $type', () => {
  const w3cStr = toW3cTokens(sampleTokens);
  const parsed = JSON.parse(w3cStr);

  assert.ok(parsed.color, 'should have color group');
  assert.ok(parsed.fontFamily, 'should have fontFamily group');
  assert.ok(parsed.dimensions, 'should have dimensions group');

  assert.equal(parsed.color.$type, 'color');
  assert.equal(parsed.fontFamily.$type, 'fontFamily');
  assert.equal(parsed.dimensions.$type, 'dimension');

  assert.equal(parsed.color['primary'].$value, '#1e40af');
  assert.deepEqual(parsed.fontFamily['heading'].$value, ['Inter', 'sans-serif']);
  assert.equal(parsed.dimensions['spacing-md'].$value, '16px');

  // Empty tokens produces valid JSON
  const emptyParsed = JSON.parse(toW3cTokens([]));
  assert.equal(emptyParsed.color.$type, 'color');
  assert.equal(emptyParsed.fontFamily.$type, 'fontFamily');
  assert.equal(emptyParsed.dimensions.$type, 'dimension');
});

test('toAiMarkdown: generates clean Markdown with headers and instructions without executable tags', () => {
  const md = toAiMarkdown(sampleTokens);
  assert.ok(md.includes('# Design tokens'));
  assert.ok(md.includes('do not invent intermediate shades or sizes'));
  assert.ok(md.includes('## Colors') || md.includes('## Color'));
  assert.ok(md.includes('## Typography') || md.includes('## FontFamily'));
  assert.ok(md.includes('## Dimensions'));
  assert.ok(md.includes('#1e40af'));
  assert.ok(md.includes('Inter, sans-serif'));
  assert.ok(md.includes('16px'));

  // Empty tokens
  const emptyMd = toAiMarkdown([]);
  assert.ok(emptyMd.includes('# Design tokens'));
});

test('exporters: untrusted values and non-executable SVG/HTML neutralization', () => {
  const maliciousTokens = [
    {
      name: 'evil-svg',
      category: 'color',
      value: 'red<svg onload="alert(1)"><script>alert("xss")</script></svg>; background: blue;'
    },
    {
      name: 'nested-script',
      category: 'spacing',
      value: '16px</style><script>alert(2)</script>'
    }
  ];

  // CSS variables must not contain raw executable tags or unescaped semicolons
  const css = toCssVariables(maliciousTokens);
  assert.ok(!css.includes('<svg onload'));
  assert.ok(!css.includes('<script>'));
  assert.ok(!css.includes('</style>'));

  // SCSS variables
  const scss = toScssVariables(maliciousTokens);
  assert.ok(!scss.includes('<svg onload'));
  assert.ok(!scss.includes('<script>'));

  // AI Markdown must not have executable HTML/SVG tags
  const md = toAiMarkdown(maliciousTokens);
  assert.ok(!md.includes('<svg onload='));
  assert.ok(!md.includes('<script>'));

  // JSON and W3C must parse as valid JSON
  assert.doesNotThrow(() => JSON.parse(toJsonTokens(maliciousTokens)));
  assert.doesNotThrow(() => JSON.parse(toW3cTokens(maliciousTokens)));
});

test('exporters: deterministic ordering and collision safety', () => {
  const tokensA = [
    { name: 'zebra', category: 'color', value: '#000000' },
    { name: 'alpha', category: 'color', value: '#ffffff' },
    { name: 'beta', category: 'spacing', value: '8px' }
  ];

  const tokensB = [
    { name: 'beta', category: 'spacing', value: '8px' },
    { name: 'zebra', category: 'color', value: '#000000' },
    { name: 'alpha', category: 'color', value: '#ffffff' }
  ];

  assert.equal(toCssVariables(tokensA), toCssVariables(tokensB));
  assert.equal(toScssVariables(tokensA), toScssVariables(tokensB));
  assert.equal(toJsonTokens(tokensA), toJsonTokens(tokensB));
  assert.equal(toW3cTokens(tokensA), toW3cTokens(tokensB));
  assert.equal(toTailwindConfig(tokensA), toTailwindConfig(tokensB));
  assert.equal(toAiMarkdown(tokensA), toAiMarkdown(tokensB));

  // Collisions within same category
  const collisionTokens = [
    { name: 'accent', category: 'color', value: '#111111' },
    { name: 'accent', category: 'color', value: '#222222' },
    { name: 'accent', category: 'color', value: '#333333' }
  ];
  const parsedJson = JSON.parse(toJsonTokens(collisionTokens));
  assert.equal(Object.keys(parsedJson.color).length, 3);
  assert.ok(parsedJson.color['accent']);
  assert.ok(parsedJson.color['accent-2']);
  assert.ok(parsedJson.color['accent-3']);
});

test('exporters: valid JavaScript evaluation and complex string escaping', () => {
  const complexTokens = [
    {
      category: 'color',
      value: '#ff0055' // unnamed token
    },
    {
      name: 'quoted-font',
      category: 'fonts',
      value: "'Open Sans', 'Helvetica Neue', sans-serif"
    },
    {
      name: 'numeric-spacing',
      category: 'spacing',
      value: 24
    }
  ];

  // Tailwind config evaluates cleanly
  const tailwindStr = toTailwindConfig(complexTokens);
  const mod = { exports: {} };
  const runModule = new Function('module', tailwindStr);
  assert.doesNotThrow(() => runModule(mod));
  assert.ok(mod.exports.theme.extend.colors);
  assert.ok(mod.exports.theme.extend.fontFamily['quoted-font']);
  assert.equal(mod.exports.theme.extend.spacing['numeric-spacing'], '24px');

  // JSON tokens handles numbers and unnamed tokens
  const jsonParsed = JSON.parse(toJsonTokens(complexTokens));
  assert.equal(jsonParsed.dimensions['numeric-spacing'], '24px');
  assert.equal(jsonParsed.fontFamily['quoted-font'], "'Open Sans', 'Helvetica Neue', sans-serif");
  assert.ok(Object.keys(jsonParsed.color).length === 1);

  // W3C tokens
  const w3cParsed = JSON.parse(toW3cTokens(complexTokens));
  assert.equal(w3cParsed.dimensions['numeric-spacing'].$value, '24px');
  assert.deepEqual(w3cParsed.fontFamily['quoted-font'].$value, ['Open Sans', 'Helvetica Neue', 'sans-serif']);

  // CSS and SCSS variables
  const css = toCssVariables(complexTokens);
  assert.ok(css.includes('24px'));
  assert.ok(css.includes("'Open Sans', 'Helvetica Neue', sans-serif"));

  const scss = toScssVariables(complexTokens);
  assert.ok(scss.includes('24px'));
  assert.ok(scss.includes("'Open Sans', 'Helvetica Neue', sans-serif"));

  // AI Markdown includes all categories and values
  const md = toAiMarkdown(complexTokens);
  assert.ok(md.includes('24px'));
  assert.ok(md.includes("'Open Sans', 'Helvetica Neue', sans-serif"));
  assert.ok(md.includes('#ff0055'));
});

test('regression (1): toTailwindConfig prevents RCE, escapes newlines, whitelists keys, and uses valid Tailwind schema', () => {
  globalThis.__tailwindRceExploited = undefined;
  globalThis.__tailwindValRce = undefined;

  const maliciousTokens = [
    {
      name: 'evil-cat',
      category: 'colors: {}, [(() => { globalThis.__tailwindRceExploited = true; return "rce"; })()]: {',
      value: '#112233'
    },
    {
      name: 'evil-val',
      category: 'color',
      value: "red'; globalThis.__tailwindValRce = true;\n// "
    },
    {
      name: 'pad',
      category: 'spacing',
      value: '16px'
    },
    {
      name: 'rounded',
      category: 'radius',
      value: '8px'
    },
    {
      name: 'heading-font',
      category: 'font-family',
      value: 'Inter, sans-serif'
    },
    {
      name: 'title-size',
      category: 'font-size',
      value: '24px'
    },
    {
      name: 'dropped',
      category: 'unknown-category-should-not-be-code',
      value: 'some-value'
    }
  ];

  const configStr = toTailwindConfig(maliciousTokens);

  // Must not contain invalid Tailwind keys
  assert.ok(!configStr.includes('color: {'), 'should use colors instead of color');
  assert.ok(!configStr.includes('dimensions: {'), 'dimensions should be split into spacing, borderRadius, fontSize');

  // Must contain valid Tailwind keys
  assert.ok(configStr.includes('colors: {'));
  assert.ok(configStr.includes('fontFamily: {'));
  assert.ok(configStr.includes('spacing: {'));
  assert.ok(configStr.includes('borderRadius: {'));
  assert.ok(configStr.includes('fontSize: {'));

  // Evaluate generated config in a clean module context
  const mod = { exports: {} };
  const runModule = new Function('module', configStr);
  assert.doesNotThrow(() => runModule(mod));

  // Observable markers must NOT have been executed
  assert.equal(globalThis.__tailwindRceExploited, undefined, 'RCE category marker must not execute');
  assert.equal(globalThis.__tailwindValRce, undefined, 'RCE value marker must not execute');

  // Unmapped category must not become code in extend
  const extend = mod.exports.theme.extend;
  assert.equal(extend['unknown-category-should-not-be-code'], undefined);
  assert.ok(extend.spacing.pad);
  assert.ok(extend.borderRadius.rounded);
  assert.ok(extend.fontSize['title-size']);
  assert.ok(extend.fontFamily['heading-font']);
});

test('regression (2): prepareTokens handles prototype collisions (constructor, __proto__, toString) without crash', () => {
  const protoTokens = [
    { name: 'constructor', category: 'constructor', value: '#123456' },
    { name: '__proto__', category: '__proto__', value: '#654321' },
    { name: 'toString', category: 'toString', value: '16px' },
    { name: 'valueOf', category: 'valueOf', value: '32px' }
  ];

  // Must not throw TypeError (e.g. usedNamesByCategory[cat].has is not a function)
  assert.doesNotThrow(() => {
    const prepared = prepareTokens(protoTokens);
    assert.equal(prepared.length, 4);
    toCssVariables(protoTokens);
    toScssVariables(protoTokens);
    toJsonTokens(protoTokens);
    toW3cTokens(protoTokens);
    toTailwindConfig(protoTokens);
    toAiMarkdown(protoTokens);
  });
});

test('regression (3): toAiMarkdown must not silently omit unmapped categories', () => {
  const tokens = [
    { name: 'accent', category: 'color', value: '#1e40af' },
    { name: 'card-shadow', category: 'shadow', value: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' },
    { name: 'modal-z', category: 'z-index', value: '1000' },
    { name: 'fade', category: 'opacity', value: '0.5' }
  ];

  const md = toAiMarkdown(tokens);

  assert.ok(md.includes('# Design tokens'));
  assert.ok(md.includes('## Colors'));
  assert.ok(md.includes('#1e40af'));

  // Unmapped categories must be present
  assert.ok(md.includes('0 4px 6px -1px rgba(0, 0, 0, 0.1)'), 'shadow value must be present');
  assert.ok(md.includes('card-shadow'), 'shadow token name must be present');
  assert.ok(md.includes('modal-z'), 'z-index token name must be present');
  assert.ok(md.includes('1000'), 'z-index value must be present');
  assert.ok(md.includes('fade'), 'opacity token name must be present');
});

test('regression (4): toCssVariables options.selector must be validated/safely rejected to prevent </style> and selector injection', () => {
  // Dangerous inputs must be safely rejected / throw
  assert.throws(() => {
    toCssVariables(sampleTokens, { selector: '</style><script>alert(1)</script>' });
  }, /Invalid CSS selector/);

  assert.throws(() => {
    toCssVariables(sampleTokens, { selector: ':root { } body { display: none; }' });
  }, /Invalid CSS selector/);

  assert.throws(() => {
    toCssVariables(sampleTokens, { selector: 'body; color: red;' });
  }, /Invalid CSS selector/);

  assert.throws(() => {
    toCssVariables(sampleTokens, { selector: 'body\n{\n}' });
  }, /Invalid CSS selector/);

  // Safe selectors must be allowed
  assert.doesNotThrow(() => {
    const valid1 = toCssVariables([], { selector: ':root' });
    assert.ok(valid1.startsWith(':root {\n'));
    const valid2 = toCssVariables([], { selector: '.theme-dark' });
    assert.ok(valid2.startsWith('.theme-dark {\n'));
    const valid3 = toCssVariables([], { selector: '[data-theme="custom"]' });
    assert.ok(valid3.startsWith('[data-theme="custom"] {\n'));
  });
});

test('regression (5): CSS and SCSS value ending backslash must not escape statement terminator', () => {
  const backslashTokens = [
    { name: 'trailing-slash', category: 'color', value: 'red\\' },
    { name: 'multi-slash', category: 'spacing', value: '16px\\\\\\' }
  ];

  const css = toCssVariables(backslashTokens);
  // Semicolon must NOT be directly preceded by an odd number of backslashes (which escapes the semicolon)
  const cssLines = css.split('\n').filter(l => l.includes('--'));
  for (const line of cssLines) {
    assert.ok(!/(?:[^\\]|^)(?:\\\\)*\\;$/.test(line), `CSS line ends with escaped semicolon: ${line}`);
    assert.ok(line.endsWith(';'), `CSS line must end with semicolon: ${line}`);
  }

  const scss = toScssVariables(backslashTokens);
  const scssLines = scss.split('\n').filter(l => l.includes('$'));
  for (const line of scssLines) {
    assert.ok(!/(?:[^\\]|^)(?:\\\\)*\\;$/.test(line), `SCSS line ends with escaped semicolon: ${line}`);
    assert.ok(line.endsWith(';'), `SCSS line must end with semicolon: ${line}`);
  }
});

test('regression (6): toW3cTokens fontFamily values must be array of strings and unknown categories must not assign invalid $type: "other"', () => {
  const tokens = [
    { name: 'body-font', category: 'font-family', value: "'Inter', sans-serif" },
    { name: 'mono-font', category: 'fonts', value: 'monospace' },
    { name: 'custom-thing', category: 'unknown-category', value: 'custom-val' }
  ];

  const w3cStr = toW3cTokens(tokens);
  const parsed = JSON.parse(w3cStr);

  // fontFamily value must be array of strings
  assert.ok(Array.isArray(parsed.fontFamily['body-font'].$value), 'fontFamily $value must be an array');
  assert.deepEqual(parsed.fontFamily['body-font'].$value, ['Inter', 'sans-serif']);
  assert.ok(Array.isArray(parsed.fontFamily['mono-font'].$value), 'single font must be array of strings');
  assert.deepEqual(parsed.fontFamily['mono-font'].$value, ['monospace']);

  // Unknown category must NOT have invalid $type: 'other'
  const customGroup = parsed['unknown-category'];
  assert.ok(customGroup, 'unknown-category group should exist');
  assert.notEqual(customGroup.$type, 'other', 'group $type must not be "other"');
  assert.notEqual(customGroup['custom-thing'].$type, 'other', 'token $type must not be "other"');
  assert.equal(customGroup['custom-thing'].$value, 'custom-val');
});

test('regression (7): normalizeTokenValue numeric dimensions plural is consistent with dimension and spacing', () => {
  assert.equal(normalizeTokenValue(16, 'dimensions'), '16px');
  assert.equal(normalizeTokenValue(0, 'dimensions'), '0px');
  assert.equal(normalizeTokenValue('16', 'dimensions'), '16px');
  assert.equal(normalizeTokenValue(24.5, 'dimensions'), '24.5px');
  assert.equal(normalizeTokenValue(16, 'radii'), '16px');
  assert.equal(normalizeTokenValue(16, 'font-sizes'), '16px');
});

test('regression (8): dedupeTokens and exporters collision naming must be deterministic regardless of input order', () => {
  const inputA = [
    { name: 'accent', category: 'color', value: '#111111' },
    { name: 'accent', category: 'color', value: '#222222' },
    { name: 'accent', category: 'color', value: '#333333' }
  ];

  const inputB = [
    { name: 'accent', category: 'color', value: '#333333' },
    { name: 'accent', category: 'color', value: '#111111' },
    { name: 'accent', category: 'color', value: '#222222' }
  ];

  const dedupedA = dedupeTokens(inputA);
  const dedupedB = dedupeTokens(inputB);

  // Each normalized value must get the exact same slug regardless of arrival order
  const slugForValA = Object.fromEntries(dedupedA.map(t => [t.normalizedValue, t.slug]));
  const slugForValB = Object.fromEntries(dedupedB.map(t => [t.normalizedValue, t.slug]));
  assert.deepEqual(slugForValA, slugForValB, 'dedupeTokens slug assignments must match across different input orders');

  // Exporters must produce identical outputs
  assert.equal(toJsonTokens(inputA), toJsonTokens(inputB), 'toJsonTokens must be deterministic');
  assert.equal(toCssVariables(inputA), toCssVariables(inputB), 'toCssVariables must be deterministic');
  assert.equal(toScssVariables(inputA), toScssVariables(inputB), 'toScssVariables must be deterministic');
  assert.equal(toTailwindConfig(inputA), toTailwindConfig(inputB), 'toTailwindConfig must be deterministic');
  assert.equal(toW3cTokens(inputA), toW3cTokens(inputB), 'toW3cTokens must be deterministic');
  assert.equal(toAiMarkdown(inputA), toAiMarkdown(inputB), 'toAiMarkdown must be deterministic');
});

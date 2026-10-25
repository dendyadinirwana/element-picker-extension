const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const repoPath = '/Users/dendyadinirwana/Library/Mobile Documents/com~apple~CloudDocs/Documents/Chrome extension/element-picker-extension';
const DesignTokens = require(path.join(repoPath, 'lib/design-tokens.js'));

// Make DesignTokens globally available as it would be when injected via content_scripts
globalThis.DesignTokens = DesignTokens;

const contentModule = require(path.join(repoPath, 'content.js'));
const {
  filterTokenCandidate,
  collectElementStyleCandidates,
  extractPageDesignTokens,
  isElementVisible,
  MAX_TOKEN_SCAN_NODES,
  MAX_PAGE_TOKENS
} = contentModule;

test('filterTokenCandidate: handles transparent, invalid, and default colors', () => {
  // Transparent colors rejected
  assert.equal(filterTokenCandidate('color', 'transparent'), null);
  assert.equal(filterTokenCandidate('color', 'rgba(0, 0, 0, 0)'), null);
  assert.equal(filterTokenCandidate('color', 'rgba(0,0,0,0)'), null);
  assert.equal(filterTokenCandidate('color', 'inherit'), null);
  assert.equal(filterTokenCandidate('color', 'initial'), null);
  assert.equal(filterTokenCandidate('color', ''), null);
  assert.equal(filterTokenCandidate('color', null), null);

  // Valid colors accepted
  assert.equal(filterTokenCandidate('color', 'rgb(255, 255, 255)'), 'rgb(255, 255, 255)');
  assert.equal(filterTokenCandidate('color', '#333333'), '#333333');
  assert.equal(filterTokenCandidate('color', 'rgba(255, 0, 0, 0.8)'), 'rgba(255, 0, 0, 0.8)');
});

test('filterTokenCandidate: handles zero and invalid spacing', () => {
  // Zero spacing rejected
  assert.equal(filterTokenCandidate('spacing', '0px'), null);
  assert.equal(filterTokenCandidate('spacing', '0'), null);
  assert.equal(filterTokenCandidate('spacing', '0.0px'), null);
  assert.equal(filterTokenCandidate('spacing', '-4px'), null);
  assert.equal(filterTokenCandidate('spacing', 'auto'), null);
  assert.equal(filterTokenCandidate('spacing', 'normal'), null);
  assert.equal(filterTokenCandidate('spacing', 'none'), null);
  assert.equal(filterTokenCandidate('spacing', 'inherit'), null);
  assert.equal(filterTokenCandidate('spacing', null), null);

  // Valid spacing accepted
  assert.equal(filterTokenCandidate('spacing', '16px'), '16px');
  assert.equal(filterTokenCandidate('spacing', '8px'), '8px');
  assert.equal(filterTokenCandidate('spacing', '1.5rem'), '1.5rem');
});

test('filterTokenCandidate: handles zero and invalid border radii', () => {
  assert.equal(filterTokenCandidate('radius', '0px'), null);
  assert.equal(filterTokenCandidate('radius', '0'), null);
  assert.equal(filterTokenCandidate('radius', 'none'), null);
  assert.equal(filterTokenCandidate('radius', null), null);

  assert.equal(filterTokenCandidate('radius', '4px'), '4px');
  assert.equal(filterTokenCandidate('radius', '8px'), '8px');
  assert.equal(filterTokenCandidate('radius', '50%'), '50%');
});

test('filterTokenCandidate: handles font size and font family', () => {
  assert.equal(filterTokenCandidate('font-size', '0px'), null);
  assert.equal(filterTokenCandidate('font-size', '0'), null);
  assert.equal(filterTokenCandidate('font-size', 'inherit'), null);
  assert.equal(filterTokenCandidate('font-size', '16px'), '16px');

  assert.equal(filterTokenCandidate('font-family', 'inherit'), null);
  assert.equal(filterTokenCandidate('font-family', 'initial'), null);
  assert.equal(filterTokenCandidate('font-family', ''), null);
  assert.equal(filterTokenCandidate('font-family', '"Inter", sans-serif'), '"Inter", sans-serif');
});

test('collectElementStyleCandidates: extracts valid styles and ignores zero-width borders', () => {
  const mockStyle = {
    color: 'rgb(17, 24, 39)',
    backgroundColor: 'rgb(255, 255, 255)',
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: 'rgb(229, 231, 235)',
    borderRightWidth: '0px',
    borderRightStyle: 'none',
    borderRightColor: 'rgb(0, 0, 0)', // zero width, should be ignored
    fontFamily: 'Inter, sans-serif',
    fontSize: '14px',
    paddingTop: '12px',
    paddingRight: '16px',
    paddingBottom: '12px',
    paddingLeft: '16px',
    marginTop: '0px', // zero spacing, should be ignored
    marginRight: 'auto', // non-finite, should be ignored
    marginBottom: '8px',
    marginLeft: '0px',
    gap: '4px',
    borderTopLeftRadius: '6px',
    borderTopRightRadius: '6px',
    borderBottomRightRadius: '0px', // zero radius, ignored
    borderBottomLeftRadius: '0px'
  };

  const candidates = collectElementStyleCandidates(mockStyle, 'button.btn-primary');

  const categories = candidates.map(c => c.category);
  assert.ok(categories.includes('color'));
  assert.ok(categories.includes('font-family'));
  assert.ok(categories.includes('font-size'));
  assert.ok(categories.includes('spacing'));
  assert.ok(categories.includes('radius'));

  // Ensure borderRightColor was ignored because width is 0px
  assert.equal(candidates.some(c => c.value === 'rgb(0, 0, 0)'), false);
  // Ensure marginTop was ignored because it is 0px
  assert.equal(candidates.some(c => c.category === 'spacing' && c.value === '0px'), false);
  // Ensure borderTopColor was collected
  assert.equal(candidates.some(c => c.value === 'rgb(229, 231, 235)'), true);
  // Ensure representative selector is set
  assert.ok(candidates.every(c => c.selector === 'button.btn-primary'));
});

test('extractPageDesignTokens: handles null, empty, or inaccessible document safely', () => {
  const resultNull = extractPageDesignTokens(null);
  assert.equal(resultNull.ok, true);
  assert.deepEqual(resultNull.tokens, []);
  assert.equal(resultNull.stats.scannedNodes, 0);

  const resultEmpty = extractPageDesignTokens({});
  assert.equal(resultEmpty.ok, true);
  assert.deepEqual(resultEmpty.tokens, []);
});

test('extractPageDesignTokens: traverses synthetic DOM, skips hidden/extension elements, and produces tokens with evidence', () => {
  // Synthetic DOM tree
  const elements = [
    {
      tagName: 'DIV',
      id: 'app',
      className: 'container',
      nodeType: 1,
      style: {
        color: 'rgb(17, 17, 17)',
        backgroundColor: 'rgb(240, 240, 240)',
        fontFamily: 'Inter, sans-serif',
        fontSize: '16px',
        paddingTop: '24px',
        paddingBottom: '24px',
        paddingLeft: '16px',
        paddingRight: '16px'
      },
      children: []
    },
    {
      tagName: 'BUTTON',
      id: 'submit-btn',
      className: 'btn primary',
      nodeType: 1,
      style: {
        color: 'rgb(255, 255, 255)',
        backgroundColor: 'rgb(37, 99, 235)',
        borderTopWidth: '1px',
        borderTopStyle: 'solid',
        borderTopColor: 'rgb(29, 78, 216)',
        fontFamily: 'Inter, sans-serif',
        fontSize: '14px',
        paddingTop: '8px',
        paddingBottom: '8px',
        paddingLeft: '16px',
        paddingRight: '16px',
        borderTopLeftRadius: '6px',
        borderTopRightRadius: '6px',
        borderBottomLeftRadius: '6px',
        borderBottomRightRadius: '6px'
      },
      children: []
    },
    {
      // Extension element: should be skipped
      tagName: 'DIV',
      id: 'ep-highlight-overlay',
      className: '',
      nodeType: 1,
      style: {
        backgroundColor: 'rgba(0, 100, 255, 0.2)'
      },
      children: []
    },
    {
      // Hidden element: should be skipped
      tagName: 'DIV',
      id: 'hidden-banner',
      className: 'hidden',
      nodeType: 1,
      style: {
        display: 'none',
        color: 'rgb(255, 0, 0)'
      },
      children: []
    }
  ];

  elements[0].children = [elements[1], elements[2], elements[3]];

  const mockDoc = {
    body: elements[0],
    documentElement: elements[0]
  };

  const getComputedStyleMock = (el) => el.style || {};

  const result = extractPageDesignTokens(mockDoc, {
    getComputedStyle: getComputedStyleMock
  });

  assert.equal(result.ok, true);
  assert.ok(Array.isArray(result.tokens));
  assert.ok(result.tokens.length > 0);

  // Evidence check on every token
  for (const token of result.tokens) {
    assert.ok(token.category, 'token must have category');
    assert.ok(token.value, 'token must have raw value');
    assert.ok(token.canonicalValue || token.normalizedValue, 'token must have canonicalValue');
    assert.ok(typeof token.count === 'number' && token.count >= 1, 'token must have occurrence count >= 1');
    assert.ok(token.selector, 'token must have representative selector');
    // Ensure no markup or arbitrary text is in the token
    assert.equal(token.value.includes('<'), false);
    assert.equal(token.value.includes('>'), false);
  }

  // Inter font family should have been aggregated with count >= 2
  const fontTokens = result.tokens.filter(t => t.category === 'font-family');
  assert.equal(fontTokens.length, 1);
  assert.equal(fontTokens[0].normalizedValue, 'Inter, sans-serif');
  assert.ok(fontTokens[0].count >= 2);

  // Extension element and hidden element colors must NOT be present
  assert.equal(result.tokens.some(t => t.value === 'rgba(0, 100, 255, 0.2)'), false);
  assert.equal(result.tokens.some(t => t.value === 'rgb(255, 0, 0)'), false);

  // Stats verification
  assert.ok(result.stats);
  assert.equal(result.stats.scannedNodes, 2); // app and submit-btn (overlay & hidden skipped)
  assert.ok(result.stats.totalExtracted > 0);
  assert.ok(result.stats.uniqueTokens > 0);
});

test('extractPageDesignTokens: enforces MAX_TOKEN_SCAN_NODES and MAX_PAGE_TOKENS caps', () => {
  // Generate 50 elements with distinct colors
  const elements = [];
  for (let i = 0; i < 50; i++) {
    elements.push({
      tagName: 'DIV',
      id: `node-${i}`,
      className: '',
      nodeType: 1,
      style: {
        color: `rgb(${i}, ${i}, ${i})`,
        paddingTop: `${i + 1}px`
      },
      children: []
    });
  }

  // Chain them or nest
  elements[0].children = elements.slice(1);
  const mockDoc = { body: elements[0] };

  // Set tight caps: maxScannedNodes = 10, maxEmittedTokens = 5
  const result = extractPageDesignTokens(mockDoc, {
    getComputedStyle: (el) => el.style || {},
    maxScannedNodes: 10,
    maxEmittedTokens: 5
  });

  assert.equal(result.ok, true);
  assert.ok(result.stats.scannedNodes <= 10);
  assert.ok(result.tokens.length <= 5);
});

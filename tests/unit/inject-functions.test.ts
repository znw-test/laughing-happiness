// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  generateSelector,
  findDataReadme,
  extractDomTree,
} from '../../webview/inject-functions.js';

// Polyfill CSS.escape for jsdom
if (typeof CSS === 'undefined' || !CSS.escape) {
  (globalThis as any).CSS = { escape: (s: string) => s.replace(/([^\w-])/g, '\\$1') };
}

// ---------------------------------------------------------------------------
// generateSelector
// ---------------------------------------------------------------------------
describe('generateSelector', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('returns "#id" format for an element with an id', () => {
    document.body.innerHTML = '<div id="main-container"><span>hi</span></div>';
    const el = document.getElementById('main-container')!;
    expect(generateSelector(el)).toBe('#main-container');
  });

  it('returns tag[data-readme="value"] format for an element with data-readme', () => {
    document.body.innerHTML = '<section data-readme="intro.md"><p>text</p></section>';
    const el = document.querySelector('section[data-readme]')!;
    expect(generateSelector(el)).toBe('section[data-readme="intro.md"]');
  });

  it('returns nth-of-type path for a deeply nested element without id or data-readme', () => {
    document.body.innerHTML =
      '<div>' +
        '<p>first</p>' +
        '<p>second</p>' +
        '<p>third</p>' +
      '</div>';
    const paragraphs = document.querySelectorAll('p');
    const second = paragraphs[1]; // the second <p>

    const selector = generateSelector(second);
    // There are 3 <p> siblings so the second one is :nth-of-type(2)
    expect(selector).toContain(':nth-of-type(2)');
    expect(selector).toContain('p');
  });

  it('stops traversal at an ancestor with id and uses it as prefix', () => {
    document.body.innerHTML =
      '<div id="wrapper">' +
        '<ul>' +
          '<li>a</li>' +
          '<li>b</li>' +
        '</ul>' +
      '</div>';
    const items = document.querySelectorAll('li');
    const secondItem = items[1];

    const selector = generateSelector(secondItem);
    // The path should start with #wrapper, not go all the way to body
    expect(selector).toMatch(/^#wrapper/);
    expect(selector).toContain(':nth-of-type(2)');
  });
});

// ---------------------------------------------------------------------------
// findDataReadme
// ---------------------------------------------------------------------------
describe('findDataReadme', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('data-readme');
  });

  it('returns data-readme from the element itself when it has the attribute', () => {
    document.body.innerHTML = '<div data-readme="self.md"><span id="target">x</span></div>';
    const el = document.querySelector('div[data-readme]')!;
    expect(findDataReadme(el)).toBe('self.md');
  });

  it('walks up to an ancestor with data-readme', () => {
    document.body.innerHTML =
      '<div data-readme="parent.md">' +
        '<section>' +
          '<span id="deep">text</span>' +
        '</section>' +
      '</div>';
    const deep = document.getElementById('deep')!;
    expect(findDataReadme(deep)).toBe('parent.md');
  });

  it('falls back to documentElement data-readme when no closer ancestor has one', () => {
    document.documentElement.setAttribute('data-readme', 'page.md');
    document.body.innerHTML = '<div><span id="leaf">text</span></div>';
    const leaf = document.getElementById('leaf')!;
    expect(findDataReadme(leaf)).toBe('page.md');
  });

  it('returns null when no ancestor has data-readme', () => {
    document.body.innerHTML = '<div><span id="orphan">text</span></div>';
    const orphan = document.getElementById('orphan')!;
    expect(findDataReadme(orphan)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// extractDomTree
// ---------------------------------------------------------------------------
describe('extractDomTree', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('produces correct tree structure from a simple HTML fragment', () => {
    document.body.innerHTML =
      '<div id="root">' +
        '<h1>Title</h1>' +
        '<p>Paragraph</p>' +
      '</div>';

    const tree = extractDomTree()!;

    // body is the root node
    expect(tree.tag).toBe('body');
    expect(tree.children).toBeDefined();
    expect(tree.children!.length).toBe(1);

    const rootDiv = tree.children![0];
    expect(rootDiv.tag).toBe('div');
    expect(rootDiv.id).toBe('root');
    expect(rootDiv.children).toBeDefined();
    expect(rootDiv.children!.length).toBe(2);
    expect(rootDiv.children![0].tag).toBe('h1');
    expect(rootDiv.children![1].tag).toBe('p');
  });

  it('skips script and style elements', () => {
    document.body.innerHTML =
      '<div id="app">' +
        '<script>var x = 1;</script>' +
        '<style>.a { color: red; }</style>' +
        '<span>visible</span>' +
      '</div>';

    const tree = extractDomTree()!;
    const appDiv = tree.children![0];

    // Only the <span> should remain; script and style are filtered out
    expect(appDiv.children).toBeDefined();
    expect(appDiv.children!.length).toBe(1);
    expect(appDiv.children![0].tag).toBe('span');
  });

  it('marks layout elements with isLayout: true', () => {
    document.body.innerHTML =
      '<div>' +
        '<section>' +
          '<span>inline</span>' +
        '</section>' +
      '</div>';

    const tree = extractDomTree()!;
    const divNode = tree.children![0];
    const sectionNode = divNode.children![0];
    const spanNode = sectionNode.children![0];

    expect(divNode.isLayout).toBe(true);
    expect(sectionNode.isLayout).toBe(true);
    expect(spanNode.isLayout).toBe(false);
  });

  it('includes dataReadme and dataComponent attributes', () => {
    document.body.innerHTML =
      '<div data-readme="comp.md" data-component="Card">' +
        '<span>text</span>' +
      '</div>';

    const tree = extractDomTree()!;
    const divNode = tree.children![0];

    expect(divNode.dataReadme).toBe('comp.md');
    expect(divNode.dataComponent).toBe('Card');
  });

  it('generates a selector for each node', () => {
    document.body.innerHTML =
      '<div id="app">' +
        '<p>text</p>' +
      '</div>';

    const tree = extractDomTree()!;
    const appDiv = tree.children![0];
    const pNode = appDiv.children![0];

    // body gets a selector (empty or 'body')
    expect(tree.selector).toBeDefined();
    expect(typeof tree.selector).toBe('string');

    // div#app should produce "#app"
    expect(appDiv.selector).toBe('#app');

    // <p> inside #app should have a selector starting with #app
    expect(pNode.selector).toContain('#app');
    expect(pNode.selector).toContain('p');
  });
});

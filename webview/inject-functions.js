/**
 * Inject-script functions extracted for standalone testing.
 * These are the same DOM algorithms embedded in webview/index.html's
 * INJECT_SCRIPT string constant. This file is used by tests only;
 * the webview continues to use its inline copy.
 */

/**
 * Generate a unique CSS selector for an element.
 * Priority: id > data-readme > nth-of-type path
 */
export function generateSelector(el) {
  if (el.id) return '#' + CSS.escape(el.id);
  if (el.getAttribute('data-readme')) {
    return el.tagName.toLowerCase() + '[data-readme="' + el.getAttribute('data-readme') + '"]';
  }
  var parts = [];
  var current = el;
  while (current && current !== document.body && current !== document.documentElement) {
    var selector = current.tagName.toLowerCase();
    if (current.id) {
      parts.unshift('#' + CSS.escape(current.id));
      break;
    }
    var parent = current.parentElement;
    if (parent) {
      var siblings = Array.from(parent.children).filter(function(c) {
        return c.tagName === current.tagName;
      });
      if (siblings.length > 1) {
        var index = siblings.indexOf(current) + 1;
        selector += ':nth-of-type(' + index + ')';
      }
    }
    parts.unshift(selector);
    current = current.parentElement;
  }
  return parts.join(' > ');
}

/**
 * Walk up the DOM to find the nearest ancestor (or self) with a data-readme attribute.
 * Falls back to the <html> element's data-readme.
 */
export function findDataReadme(el) {
  var current = el;
  while (current && current !== document.documentElement) {
    var readme = current.getAttribute('data-readme');
    if (readme) return readme;
    current = current.parentElement;
  }
  return document.documentElement.getAttribute('data-readme') || null;
}

/**
 * Extract a simplified DOM tree from document.body.
 * Skips <script>, <style>, and plugin-internal elements.
 */
export function extractDomTree() {
  function buildNode(el) {
    if (!el || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') return null;
    if (el.className && typeof el.className === 'string' && el.className.indexOf('__plugin-') !== -1) {
      if (el.classList.contains('__plugin-global-label')) return null;
    }
    var children = [];
    for (var i = 0; i < el.children.length; i++) {
      var node = buildNode(el.children[i]);
      if (node) children.push(node);
    }
    var isLayout = ['div','header','main','footer','nav','section','aside','article']
      .indexOf(el.tagName.toLowerCase()) !== -1;
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || null,
      className: el.className && typeof el.className === 'string'
        ? el.className.split(' ').filter(function(c) { return !c.startsWith('__plugin-'); }).join(' ')
        : null,
      isLayout: isLayout,
      dataReadme: el.getAttribute('data-readme') || null,
      dataComponent: el.getAttribute('data-component') || null,
      children: children.length > 0 ? children : undefined,
      selector: generateSelector(el)
    };
  }
  return buildNode(document.body);
}

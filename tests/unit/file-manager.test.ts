import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createTempProject } from '../helpers/setup.js';
import { FileManager } from '../../server/file-manager.js';
import fs from 'node:fs/promises';
import path from 'node:path';

let projectDir: string;
let cleanup: () => Promise<void>;
let fm: FileManager;

beforeEach(async () => {
  const tmp = await createTempProject();
  projectDir = tmp.dir;
  cleanup = tmp.cleanup;
  fm = new FileManager(projectDir);
});

afterEach(async () => {
  await cleanup();
});

// ---------------------------------------------------------------------------
// resolveSafePath
// ---------------------------------------------------------------------------
describe('resolveSafePath', () => {
  it('resolves a normal relative path to an absolute path within projectDir', () => {
    const resolved = fm.resolveSafePath('首页.html');
    expect(resolved).toBe(path.resolve(projectDir, '首页.html'));
    expect(resolved.startsWith(path.resolve(projectDir))).toBe(true);
  });

  it('throws on "../../etc/passwd" directory traversal', () => {
    expect(() => fm.resolveSafePath('../../etc/passwd')).toThrow(/路径越界/);
  });

  it('allows deeply nested but valid paths', () => {
    const deep = path.join('a', 'b', 'c', 'd', 'e', 'file.html');
    const resolved = fm.resolveSafePath(deep);
    expect(resolved).toBe(path.resolve(projectDir, deep));
    expect(resolved.startsWith(path.resolve(projectDir))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// scanPages
// ---------------------------------------------------------------------------
describe('scanPages', () => {
  it('finds all HTML files and returns correct page count', async () => {
    const pages = await fm.scanPages();
    expect(pages).toHaveLength(2);
  });

  it('correctly extracts pageName, title, and readmeFile for each page', async () => {
    const pages = await fm.scanPages();

    // Pages are sorted by pageName localeCompare
    const homePage = pages.find(p => p.pageName === '首页');
    expect(homePage).toBeDefined();
    expect(homePage!.htmlFile).toBe('首页.html');
    expect(homePage!.title).toBe('首页 - 设计工具');
    expect(homePage!.readmeFile).toBe('首页.md');

    const userPage = pages.find(p => p.pageName === '用户管理');
    expect(userPage).toBeDefined();
    expect(userPage!.htmlFile).toBe('用户管理.html');
    expect(userPage!.title).toBe('用户管理 - 设计工具');
    expect(userPage!.readmeFile).toBe('用户管理.md');
  });

  it('returns empty array for directory with no HTML files', async () => {
    const emptyDir = await fs.mkdtemp(path.join(projectDir, 'empty-'));
    const emptyFm = new FileManager(emptyDir);
    const pages = await emptyFm.scanPages();
    expect(pages).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// readPageContent
// ---------------------------------------------------------------------------
describe('readPageContent', () => {
  it('returns html, markdown, and readmePath for a page with data-readme', async () => {
    const result = await fm.readPageContent('首页');
    expect(result.html).toContain('<html');
    expect(result.html).toContain('data-readme="首页.md"');
    expect(result.readmePath).toBe('首页.md');
    expect(result.markdown).not.toBeNull();
    expect(typeof result.markdown).toBe('string');
    expect(result.markdown!.length).toBeGreaterThan(0);
  });

  it('returns markdown: null when a page has no data-readme', async () => {
    // Create a temp HTML file without data-readme on the <html> tag
    await fs.writeFile(
      path.join(projectDir, 'no-readme.html'),
      '<!DOCTYPE html>\n<html lang="zh-CN">\n<head><title>No Readme</title></head>\n<body></body>\n</html>',
      'utf-8',
    );
    const result = await fm.readPageContent('no-readme');
    expect(result.html).toContain('<html');
    expect(result.readmePath).toBeNull();
    expect(result.markdown).toBeNull();
  });

  it('throws with clear error for nonexistent page name', async () => {
    await expect(fm.readPageContent('不存在的页面')).rejects.toThrow(/文件不存在/);
  });
});

// ---------------------------------------------------------------------------
// writeFile
// ---------------------------------------------------------------------------
describe('writeFile', () => {
  it('writes content to target path (verified with read-back)', async () => {
    const content = '<html><body>Hello World</body></html>';
    await fm.writeFile('test-output.html', content);
    const readBack = await fs.readFile(path.join(projectDir, 'test-output.html'), 'utf-8');
    expect(readBack).toBe(content);
  });

  it('does not leave a .tmp file after successful write', async () => {
    await fm.writeFile('test-output.html', 'some content');
    const tmpPath = path.join(projectDir, 'test-output.html.tmp');
    await expect(fs.access(tmpPath)).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// getReadmeReferenceCount
// ---------------------------------------------------------------------------
describe('getReadmeReferenceCount', () => {
  it('returns correct count for "操作按钮说明.md"', async () => {
    // 首页.html has 1 button with data-readme="操作按钮说明.md"
    // 用户管理.html has 3 buttons with data-readme="操作按钮说明.md"
    const count = await fm.getReadmeReferenceCount('操作按钮说明.md');
    expect(count).toBe(4);
  });

  it('returns 0 for a nonexistent markdown path', async () => {
    const count = await fm.getReadmeReferenceCount('does-not-exist.md');
    expect(count).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// validate
// ---------------------------------------------------------------------------
describe('validate', () => {
  it('reports "缺少 data-readme" error for HTML files without data-readme on <html> tag', async () => {
    // Create an HTML file without data-readme on the <html> tag
    await fs.writeFile(
      path.join(projectDir, 'missing-readme.html'),
      '<!DOCTYPE html>\n<html lang="zh-CN">\n<head><title>Missing</title></head>\n<body></body>\n</html>',
      'utf-8',
    );
    const issues = await fm.validate();
    const missingReadmeIssues = issues.filter(
      i => i.severity === 'error' && i.message.includes('缺少 data-readme'),
    );
    expect(missingReadmeIssues.length).toBeGreaterThanOrEqual(1);
    expect(missingReadmeIssues.some(i => i.file === 'missing-readme.html')).toBe(true);
  });

  it('reports "引用的 Markdown 文件不存在" for broken references', async () => {
    // Create an HTML file that references a non-existent markdown file
    await fs.writeFile(
      path.join(projectDir, 'broken-ref.html'),
      '<!DOCTYPE html>\n<html lang="zh-CN" data-readme="不存在的文档.md">\n<head><title>Broken</title></head>\n<body><button data-readme="也不存在.md">btn</button></body>\n</html>',
      'utf-8',
    );
    const issues = await fm.validate();
    const brokenRefIssues = issues.filter(
      i => i.severity === 'error' && i.message.includes('引用的 Markdown 文件不存在'),
    );
    expect(brokenRefIssues.length).toBeGreaterThanOrEqual(1);
    expect(brokenRefIssues.some(i => i.file === 'broken-ref.html')).toBe(true);
  });

  it('detects orphan markdown files (warning severity)', async () => {
    // Create a markdown file that is not referenced by any HTML
    await fs.writeFile(
      path.join(projectDir, 'orphan-doc.md'),
      '# Orphan Document\n\nThis file is not referenced anywhere.',
      'utf-8',
    );
    const issues = await fm.validate();
    const orphanIssues = issues.filter(
      i => i.severity === 'warning' && i.message.includes('未被任何 HTML 引用的 Markdown 文件'),
    );
    expect(orphanIssues.length).toBeGreaterThanOrEqual(1);
    expect(orphanIssues.some(i => i.file === 'orphan-doc.md')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// scanGlobalComponents
// ---------------------------------------------------------------------------
describe('scanGlobalComponents', () => {
  it('finds "global-nav" component', async () => {
    const components = await fm.scanGlobalComponents();
    const globalNav = components.find(c => c.name === 'global-nav');
    expect(globalNav).toBeDefined();
    expect(globalNav!.sampleHtml).toContain('global-nav');
  });

  it('returns correct page list showing it appears across both pages', async () => {
    const components = await fm.scanGlobalComponents();
    const globalNav = components.find(c => c.name === 'global-nav');
    expect(globalNav).toBeDefined();
    expect(globalNav!.pages).toContain('首页');
    expect(globalNav!.pages).toContain('用户管理');
    expect(globalNav!.pages).toHaveLength(2);
  });
});

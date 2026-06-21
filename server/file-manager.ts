import fs from 'node:fs/promises';
import path from 'node:path';
import type { PageInfo, ValidateIssue, GlobalComponentInfo } from './types.js';

// Regex patterns for lightweight HTML parsing (no jsdom needed)
const DATA_README_RE = /<html[^>]*\bdata-readme="([^"]+)"/i;
const NODE_README_RE = /data-readme="([^"]+)"/g;
const TITLE_RE = /<title>([^<]*)<\/title>/i;
const DATA_COMPONENT_RE = /data-component="([^"]+)"/g;
const STYLE_ATTR_RE = /style="([^"]+)"/g;

export class FileManager {
  constructor(private projectDir: string) {}

  // ── Path safety ────────────────────────────────────────────

  /**
   * Resolve a relative path against projectDir and verify it stays within bounds.
   * Prevents directory traversal attacks (e.g. ../../etc/passwd).
   */
  resolveSafePath(relativePath: string): string {
    const resolved = path.resolve(this.projectDir, relativePath);
    if (!resolved.startsWith(path.resolve(this.projectDir))) {
      throw new Error(`路径越界: ${relativePath} 解析后超出项目目录范围`);
    }
    return resolved;
  }

  // ── Scanning ───────────────────────────────────────────────

  /**
   * Scan projectDir for all .html files (flat, no recursion).
   * Extract pageName, title, and data-readme from each file.
   */
  async scanPages(): Promise<PageInfo[]> {
    const entries = await fs.readdir(this.projectDir);
    const htmlFiles = entries.filter(f => f.endsWith('.html'));
    const pages: PageInfo[] = [];

    for (const file of htmlFiles) {
      const pageName = file.replace(/\.html$/, '');
      const fullPath = path.join(this.projectDir, file);

      try {
        // Read first ~2KB for the <html> tag and <title> (usually at the top)
        const handle = await fs.open(fullPath, 'r');
        const buf = Buffer.alloc(2048);
        await handle.read(buf, 0, 2048, 0);
        await handle.close();
        const head = buf.toString('utf-8');

        const readmeMatch = DATA_README_RE.exec(head);
        const titleMatch = TITLE_RE.exec(head);

        pages.push({
          pageName,
          htmlFile: file,
          readmeFile: readmeMatch ? readmeMatch[1] : undefined,
          title: titleMatch ? titleMatch[1] : pageName,
        });
      } catch {
        // Skip unreadable files
        pages.push({
          pageName,
          htmlFile: file,
          title: pageName,
        });
      }
    }

    return pages.sort((a, b) => a.pageName.localeCompare(b.pageName));
  }

  // ── Reading ────────────────────────────────────────────────

  /**
   * Read full HTML content and its page-level Markdown (if data-readme declared).
   */
  async readPageContent(pageName: string): Promise<{
    html: string;
    markdown: string | null;
    readmePath: string | null;
  }> {
    const htmlRelPath = `${pageName}.html`;
    const htmlFullPath = this.resolveSafePath(htmlRelPath);

    let html: string;
    try {
      html = await fs.readFile(htmlFullPath, 'utf-8');
    } catch {
      throw new Error(`文件不存在: ${htmlRelPath}`);
    }

    // Extract data-readme from <html> tag
    const readmeMatch = DATA_README_RE.exec(html);
    const readmePath = readmeMatch ? readmeMatch[1] : null;

    let markdown: string | null = null;
    if (readmePath) {
      try {
        const mdFullPath = this.resolveSafePath(readmePath);
        markdown = await fs.readFile(mdFullPath, 'utf-8');
      } catch {
        // Markdown file declared but doesn't exist
        markdown = null;
      }
    }

    return { html, markdown, readmePath };
  }

  /**
   * Read a node-level Markdown file by its relative path.
   */
  async readNodeMarkdown(readmePath: string): Promise<string> {
    const fullPath = this.resolveSafePath(readmePath);
    return fs.readFile(fullPath, 'utf-8');
  }

  /**
   * Read any file relative to projectDir.
   */
  async readFileContent(relativePath: string): Promise<string> {
    const fullPath = this.resolveSafePath(relativePath);
    return fs.readFile(fullPath, 'utf-8');
  }

  // ── Writing ────────────────────────────────────────────────

  /**
   * Atomic write: write to .tmp then rename to prevent corruption.
   */
  async writeFile(relativePath: string, content: string): Promise<void> {
    const fullPath = this.resolveSafePath(relativePath);
    const tmpPath = fullPath + '.tmp';
    await fs.writeFile(tmpPath, content, 'utf-8');
    await fs.rename(tmpPath, fullPath);
  }

  // ── Reference counting ─────────────────────────────────────

  /**
   * Count how many data-readme attributes across all HTML files reference the given path.
   */
  async getReadmeReferenceCount(readmePath: string): Promise<number> {
    const entries = await fs.readdir(this.projectDir);
    const htmlFiles = entries.filter(f => f.endsWith('.html'));
    let count = 0;

    for (const file of htmlFiles) {
      const content = await fs.readFile(
        path.join(this.projectDir, file), 'utf-8'
      );
      let match: RegExpExecArray | null;
      NODE_README_RE.lastIndex = 0;
      while ((match = NODE_README_RE.exec(content)) !== null) {
        if (match[1] === readmePath) count++;
      }
    }

    return count;
  }

  // ── Validation ─────────────────────────────────────────────

  /**
   * Validate HTML-Markdown consistency across the project.
   */
  async validate(): Promise<ValidateIssue[]> {
    const issues: ValidateIssue[] = [];
    const pages = await this.scanPages();
    const allReferencedMd = new Set<string>();
    const entries = await fs.readdir(this.projectDir);
    const allMdFiles = new Set(entries.filter(f => f.endsWith('.md')));

    for (const page of pages) {
      const htmlFullPath = path.join(this.projectDir, page.htmlFile);
      const htmlContent = await fs.readFile(htmlFullPath, 'utf-8');

      // Check 1: data-readme on <html> tag
      if (!page.readmeFile) {
        issues.push({
          severity: 'error',
          file: page.htmlFile,
          message: '缺少 data-readme 声明',
          suggestion: `在 <html> 标签上添加 data-readme="${page.pageName}.md"`,
        });
      } else {
        allReferencedMd.add(page.readmeFile);
      }

      // Check 2: referenced Markdown files exist
      NODE_README_RE.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = NODE_README_RE.exec(htmlContent)) !== null) {
        const readmeRef = match[1];
        allReferencedMd.add(readmeRef);
        try {
          await fs.access(path.join(this.projectDir, readmeRef));
        } catch {
          issues.push({
            severity: 'error',
            file: page.htmlFile,
            message: `引用的 Markdown 文件不存在: ${readmeRef}`,
            suggestion: `创建文件 ${readmeRef}`,
          });
        }
      }

      // Check 4: duplicate inline styles (≥3 times)
      STYLE_ATTR_RE.lastIndex = 0;
      const styleCounts = new Map<string, number>();
      let styleMatch: RegExpExecArray | null;
      while ((styleMatch = STYLE_ATTR_RE.exec(htmlContent)) !== null) {
        const val = styleMatch[1];
        styleCounts.set(val, (styleCounts.get(val) || 0) + 1);
      }
      for (const [style, count] of styleCounts) {
        if (count >= 3) {
          issues.push({
            severity: 'info',
            file: page.htmlFile,
            message: `样式重复 ${count} 次，建议提取为 class: style="${style.substring(0, 60)}..."`,
          });
        }
      }
    }

    // Check 3: orphan Markdown files
    for (const mdFile of allMdFiles) {
      if (!allReferencedMd.has(mdFile)) {
        issues.push({
          severity: 'warning',
          file: mdFile,
          message: `未被任何 HTML 引用的 Markdown 文件: ${mdFile}`,
        });
      }
    }

    return issues;
  }

  // ── Global components ──────────────────────────────────────

  /**
   * Scan all HTML files for data-component attributes.
   */
  async scanGlobalComponents(): Promise<GlobalComponentInfo[]> {
    const pages = await this.scanPages();
    const componentMap = new Map<string, { pages: string[]; sampleHtml: string }>();

    for (const page of pages) {
      const htmlContent = await fs.readFile(
        path.join(this.projectDir, page.htmlFile), 'utf-8'
      );

      DATA_COMPONENT_RE.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = DATA_COMPONENT_RE.exec(htmlContent)) !== null) {
        const name = match[1];
        if (!componentMap.has(name)) {
          // Extract a sample of the component's HTML
          const startIdx = htmlContent.lastIndexOf('<', match.index);
          const snippet = htmlContent.substring(startIdx, startIdx + 3000);
          componentMap.set(name, { pages: [page.pageName], sampleHtml: snippet });
        } else {
          const info = componentMap.get(name)!;
          if (!info.pages.includes(page.pageName)) {
            info.pages.push(page.pageName);
          }
        }
      }
    }

    return Array.from(componentMap.entries()).map(([name, info]) => ({
      name,
      pages: info.pages,
      sampleHtml: info.sampleHtml,
    }));
  }
}

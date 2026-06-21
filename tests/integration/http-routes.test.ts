import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import { startHttpServer, resetServerState } from '../../server/http-server.js';
import { createTempProject } from '../helpers/setup.js';

let tempDir: string;
let cleanup: () => Promise<void>;
let state: { url: string; token: string; port: number; running: boolean; projectDir: string };

function httpGet(urlPath: string): Promise<{ status: number; body: string; headers: Record<string, string> }> {
  return new Promise((resolve, reject) => {
    http.get(`${state.url}${urlPath}`, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        resolve({
          status: res.statusCode || 0,
          body,
          headers: res.headers as Record<string, string>,
        });
      });
    }).on('error', reject);
  });
}

beforeAll(async () => {
  const project = await createTempProject();
  tempDir = project.dir;
  cleanup = project.cleanup;
  state = await startHttpServer(tempDir, 19000);
});

afterAll(async () => {
  await cleanup();
  resetServerState();
});

describe('Static routes', () => {
  it('GET / returns webview HTML', async () => {
    const res = await httpGet('/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('<!DOCTYPE html>');
  });

  it('GET /index.html also returns webview HTML', async () => {
    const res = await httpGet('/index.html');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('<!DOCTYPE html>');
  });
});

describe('API routes', () => {
  it('GET /api/pages returns JSON with pages array (2 pages)', async () => {
    const res = await httpGet('/api/pages');
    expect(res.status).toBe(200);
    const data = JSON.parse(res.body);
    expect(data.pages).toBeInstanceOf(Array);
    expect(data.pages).toHaveLength(2);
  });

  it('GET /api/page/首页 returns JSON with html, markdown, readmePath, pageName fields', async () => {
    const res = await httpGet('/api/page/%E9%A6%96%E9%A1%B5');
    expect(res.status).toBe(200);
    const data = JSON.parse(res.body);
    expect(data).toHaveProperty('html');
    expect(data).toHaveProperty('markdown');
    expect(data).toHaveProperty('readmePath');
    expect(data).toHaveProperty('pageName');
    expect(data.pageName).toBe('首页');
    expect(typeof data.html).toBe('string');
  });

  it('GET /api/page/nonexistent returns 500 with error JSON', async () => {
    const res = await httpGet('/api/page/nonexistent');
    expect(res.status).toBe(500);
    const data = JSON.parse(res.body);
    expect(data).toHaveProperty('error');
  });
});

describe('Project file routes', () => {
  it('GET /project/首页.md returns markdown content', async () => {
    const res = await httpGet('/project/%E9%A6%96%E9%A1%B5.md');
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
  });

  it('GET /project/file.exe returns 403 Forbidden (file type not allowed)', async () => {
    const res = await httpGet('/project/file.exe');
    expect(res.status).toBe(403);
    expect(res.body).toContain('Forbidden');
  });

  it('GET /project/../../etc/passwd returns error (path traversal blocked)', async () => {
    const res = await httpGet('/project/../../etc/passwd');
    // Path traversal is blocked — either by URL normalization (404) or
    // by the server's resolveSafePath check (500). Either way, no file
    // content should be returned.
    expect(res.status).not.toBe(200);
  });
});

describe('Static asset route', () => {
  it('GET /static/marked.min.js returns JavaScript content', async () => {
    const res = await httpGet('/static/marked.min.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('javascript');
    expect(res.body.length).toBeGreaterThan(0);
  });
});

describe('404 route', () => {
  it('GET /unknown-route returns 404', async () => {
    const res = await httpGet('/unknown-route');
    expect(res.status).toBe(404);
    expect(res.body).toContain('Not Found');
  });
});

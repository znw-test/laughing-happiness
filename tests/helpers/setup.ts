import { mkdtemp, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const SAMPLE_PROJECT = path.resolve('examples', 'sample-project');

/**
 * Create a temporary copy of the sample project for testing.
 * Returns the temp directory path and a cleanup function.
 */
export async function createTempProject(): Promise<{ dir: string; cleanup: () => Promise<void> }> {
  const dir = await mkdtemp(path.join(tmpdir(), 'design-test-'));
  await cp(SAMPLE_PROJECT, dir, { recursive: true });
  return {
    dir,
    cleanup: () => rm(dir, { recursive: true, force: true }),
  };
}

import { exec } from 'child_process';

/**
 * Open a URL in the system default browser.
 * macOS: open, Windows: start, Linux: xdg-open
 */
export function openBrowser(url: string): Promise<void> {
  const platform = process.platform;
  let command: string;

  if (platform === 'darwin') {
    command = `open "${url}"`;
  } else if (platform === 'win32') {
    // Windows start command: first "" is window title, second is URL
    command = `start "" "${url}"`;
  } else {
    command = `xdg-open "${url}"`;
  }

  return new Promise((resolve, reject) => {
    exec(command, (error) => {
      if (error) reject(new Error(`无法打开浏览器: ${error.message}`));
      else resolve();
    });
  });
}

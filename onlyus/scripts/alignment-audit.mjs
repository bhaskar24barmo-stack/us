import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(APP_ROOT, 'dist');

const VIEWPORTS = [
  { name: '360dp', width: 360, height: 800 },
  { name: '390dp', width: 390, height: 844 },
  { name: '430dp', width: 430, height: 932 },
];

const THEMES = ['dark', 'cream', 'rose', 'ocean', 'emerald'];
const ROUTES = ['/home', '/chats', '/gallery', '/us', '/more', '/profile', '/design-lab', '/privacy'];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

function findBrowserExecutable() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function main() {
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error('dist/ not found. Run vite build before alignment audit.');
  }

  const executablePath = findBrowserExecutable();
  const { server, baseUrl } = await startStaticServer();
  const saveScreenshots = process.argv.includes('--screenshots');
  const outDir = path.join(APP_ROOT, 'audit-screenshots');
  if (saveScreenshots) fs.mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });

  const failures = [];
  let checksRun = 0;

  try {
    for (const vp of VIEWPORTS) {
      for (const theme of THEMES) {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          deviceScaleFactor: 2,
        });
        await context.addInitScript((activeTheme) => {
          localStorage.setItem(
            'onlyus.v5',
            JSON.stringify({
              currentUserRole: 'me',
              onboarded: true,
              settings: { themeMode: activeTheme },
            })
          );
        }, theme);

        const page = await context.newPage();
        const pageErrors = [];
        page.on('pageerror', (err) => pageErrors.push(err.message));

        // Audit all routes on dark & cream at 390dp, plus core shell routes across every (viewport x theme)
        const targetRoutes =
          vp.name === '390dp' && (theme === 'dark' || theme === 'cream')
            ? ROUTES
            : ['/home', '/design-lab'];

        for (const route of targetRoutes) {
          await page.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle' });
          await page.waitForTimeout(180);

          const result = await page.evaluate(() => {
            const docEl = document.documentElement;
            const overflowPx = docEl.scrollWidth - docEl.clientWidth;
            const activeTheme = docEl.getAttribute('data-theme') || '';

            const parseColor = (cssColor) => {
              const c = document.createElement('canvas');
              c.width = 1;
              c.height = 1;
              const ctx = c.getContext('2d');
              ctx.clearRect(0, 0, 1, 1);
              ctx.fillStyle = cssColor;
              ctx.fillRect(0, 0, 1, 1);
              const d = ctx.getImageData(0, 0, 1, 1).data;
              return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
            };
            const relLum = ({ r, g, b }) => {
              const lin = [r, g, b].map((v) => {
                const s = v / 255;
                return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
              });
              return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
            };
            const contrastRatio = (fg, bg) => {
              const l1 = Math.max(relLum(fg), relLum(bg));
              const l2 = Math.min(relLum(fg), relLum(bg));
              return (l1 + 0.05) / (l2 + 0.05);
            };

            const cs = getComputedStyle(docEl);
            const canvasBg = parseColor(cs.getPropertyValue('--surface-canvas').trim() || '#0d0d11');
            const textPrimary = parseColor(cs.getPropertyValue('--text-primary').trim() || '#f6f4f0');
            const contrast = contrastRatio(textPrimary, canvasBg);

            const smallTargets = [];
            const candidates = Array.from(document.querySelectorAll('main button, main a[href], nav a[href], nav button'));
            for (const el of candidates) {
              const rect = el.getBoundingClientRect();
              if (rect.width === 0 || rect.height === 0) continue;
              const style = getComputedStyle(el);
              if (style.visibility === 'hidden' || style.display === 'none') continue;
              if (rect.width < 43.5 || rect.height < 43.5) {
                smallTargets.push({
                  tag: el.tagName.toLowerCase(),
                  label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 32),
                  w: Math.round(rect.width),
                  h: Math.round(rect.height),
                });
              }
            }

            return { overflowPx, activeTheme, contrast, smallTargets };
          });

          checksRun += 1;
          if (result.overflowPx > 1) {
            failures.push(`${vp.name} ${theme} ${route}: horizontal overflow ${result.overflowPx}px`);
          }
          if (result.activeTheme !== theme) {
            failures.push(`${vp.name} ${theme} ${route}: expected data-theme="${theme}", got "${result.activeTheme}"`);
          }
          if (result.contrast < 4.5) {
            failures.push(`${vp.name} ${theme} ${route}: contrast ${result.contrast.toFixed(2)} < 4.5`);
          }
          if (result.smallTargets.length > 0) {
            failures.push(
              `${vp.name} ${theme} ${route}: tap target(s) < 44dp -> ${JSON.stringify(result.smallTargets)}`
            );
          }

          if (saveScreenshots && vp.name === '390dp' && route === '/home') {
            await page.screenshot({ path: path.join(outDir, `${vp.name}-${theme}.png`) });
          }
        }

        if (pageErrors.length > 0) {
          failures.push(`${vp.name} ${theme}: pageerror -> ${pageErrors.join(' | ')}`);
        }

        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }

  console.log(`ALIGNMENT_AUDIT: ${checksRun} (viewport x theme x route) checks completed.`);
  if (failures.length > 0) {
    console.error('ALIGNMENT_AUDIT_FAILURES:\n' + failures.map((f) => ` - ${f}`).join('\n'));
    process.exit(1);
  }
  console.log('ALIGNMENT_AUDIT_PASSED');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

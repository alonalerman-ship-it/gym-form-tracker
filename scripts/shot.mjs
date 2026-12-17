import { chromium, devices } from 'playwright';
import { preview } from 'vite';
const s = await preview({ preview: { port: 4179 } });
const b = await chromium.launch(); const p = await b.newPage({ ...devices['iPhone 13'] });
await p.goto('http://localhost:4179/'); await p.waitForTimeout(800);
await p.screenshot({ path: '/tmp/fc-home.png' });
const btn = p.getByText(/Flat Bench Press/i).first(); await btn.click(); await p.waitForTimeout(500);
await p.screenshot({ path: '/tmp/fc-pick.png' });
await b.close(); await s.close();
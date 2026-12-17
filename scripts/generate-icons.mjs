#!/usr/bin/env node
/** Genera los íconos de la app (PNG) a partir del monograma vectorial FP. Requiere Playwright/Chromium. */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');
const GOLD = '#C9A66B';

const mark = (fill = 'url(#g)', white = '#FFFFFF', ring = true) => `
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#E4CB98"/><stop offset=".5" stop-color="${GOLD}"/><stop offset="1" stop-color="#8E7344"/></linearGradient></defs>
  ${ring ? `<circle cx="50" cy="50" r="46" stroke="${fill}" stroke-width="2.5" fill="none"/><circle cx="50" cy="50" r="40" stroke="rgba(201,166,107,.35)" stroke-width="1" fill="none"/>` : ''}
  <path d="M30 30 L70 30 L66 38 L40 38 L40 47 L60 47 L56 55 L40 55 L40 72 L30 72 Z" fill="${fill}"/>
  <path d="M52 59 L64 59 C72 59 74 64 74 67 C74 71 71 75 64 75 L58 75 L58 80 L52 80 Z M58 64 L58 70 L63 70 C66 70 67 69 67 67 C67 65 66 64 63 64 Z" fill="${white}"/>`;

const jobs = [
  // Ícono completo (fondo negro)
  { file: 'icon.png', size: 1024, bg: '#080808', scale: 0.78, svg: mark() },
  // Adaptativo Android: primer plano transparente, dentro de la zona segura (~66 %)
  { file: 'android-icon-foreground.png', size: 1024, bg: 'transparent', scale: 0.58, svg: mark() },
  { file: 'android-icon-monochrome.png', size: 1024, bg: 'transparent', scale: 0.58, svg: mark('#FFFFFF', '#FFFFFF') },
  { file: 'splash-icon.png', size: 1024, bg: 'transparent', scale: 0.7, svg: mark() },
  { file: 'favicon.png', size: 48, bg: '#080808', scale: 0.9, svg: mark() },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const j of jobs) {
  await page.setViewportSize({ width: j.size, height: j.size });
  const inner = Math.round(j.size * j.scale);
  await page.setContent(`<html><body style="margin:0;background:${j.bg};display:flex;align-items:center;justify-content:center;width:${j.size}px;height:${j.size}px">
    <svg width="${inner}" height="${inner}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${j.svg}</svg></body></html>`);
  await page.screenshot({ path: join(OUT, j.file), omitBackground: j.bg === 'transparent' });
  console.log('✓', j.file);
}
await browser.close();

#!/usr/bin/env node
// Copyright 2026 Google LLC
// SPDX-License-Identifier: Apache-2.0
/**
 * Automated Playwright headless Chromium QA capture & WCAG pixel-contrast
 * runner for multi-plane 2.5D scroll storytelling websites.
 *
 * Captures 1440x900, 1366x768, 390x844, ?reducedMotion=1 (with reduced-motion
 * media emulated), and transition boundaries (start-0.001, start, 25%, 50%,
 * 95%), verifying HTTP status, visible images, and desktop WCAG contrast.
 */

import fsp from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { checkPixelContrast, parseNum } from './layer_pipeline.mjs';

const VIEWPORTS = [
  { name: '1610', width: 1440, height: 900, auditContrast: true },
  { name: '169', width: 1366, height: 768, auditContrast: true },
  { name: 'mobile', width: 390, height: 844, auditContrast: false },
];

function parseCli(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      help: { type: 'boolean', short: 'h' },
      url: { type: 'string', default: 'http://localhost:8124' },
      'out-dir': { type: 'string', default: './qa-out' },
      chapters: { type: 'string', default: '0.00,0.25,0.50,0.75,0.96' },
      transitions: { type: 'string', default: '' },
      'reduced-motion-p': { type: 'string', default: '0.00,0.50,0.96' },
      'cover-allow-busy-bg': { type: 'boolean', default: false },
      'skip-contrast': { type: 'boolean', default: false },
      'max-luma-std': { type: 'string', default: '0.20' },
      timeout: { type: 'string', default: '25000' },
    },
    strict: true,
  });

  if (values.help) {
    console.log(`Usage: node qa_capture.mjs [options]
  --url <url>                 Base URL of preview server (default: http://localhost:8124)
  --out-dir <dir>             Output directory for PNGs and boxes JSON (default: ./qa-out)
  --chapters <p1,p2,...>      Comma-separated chapter scroll stops (0..1)
  --transitions <s:e,...>     Transition windows (sampled at start-0.001, start, 25%, 50%, 95%)
  --reduced-motion-p <p,...>  Scroll stops for ?reducedMotion=1 captures (default: 0.00,0.50,0.96)
  --cover-allow-busy-bg       Relax bg_std on monumental Z-sandwiched cover titles
  --skip-contrast             Capture screenshots and boxes without running check-contrast
  --max-luma-std <num>        Max background luminance std dev (default: 0.20)
  --timeout <ms>              Max wait per frame for #screenshot-ready (default: 25000)`);
    process.exit(0);
  }

  const splitStops = (str, flag) =>
    str.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
      parseNum(s, flag, 0, 1);
      return s;
    });

  const transitions = values.transitions.split(',').map((s) => s.trim()).filter(Boolean).map((pair) => {
    const parts = pair.split(':');
    if (parts.length !== 2) throw new Error(`Invalid transition range "${pair}". Use start:end.`);
    const start = parseNum(parts[0], '--transitions', 0, 1);
    const end = parseNum(parts[1], '--transitions', 0, 1);
    if (end <= start) throw new Error(`Invalid transition range "${pair}". End must be > start.`);
    return { start, end };
  });

  return {
    url: values.url,
    outDir: values['out-dir'],
    chapters: splitStops(values.chapters, '--chapters'),
    transitions,
    reducedMotionP: splitStops(values['reduced-motion-p'], '--reduced-motion-p'),
    coverAllowBusyBg: values['cover-allow-busy-bg'],
    skipContrast: values['skip-contrast'],
    maxLumaStd: parseNum(values['max-luma-std'], '--max-luma-std', 0, 1),
    waitTimeoutMs: parseNum(values.timeout, '--timeout', 0, Infinity, true),
  };
}

function buildUrl(baseUrl, params) {
  const u = new URL(baseUrl);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  return u.toString();
}

const fmtP = (p) => Number(p).toFixed(3).replace('.', '_');

async function extractPageDiagnostics(page, { isCoverBeat, coverAllowBusyBg, collectBoxes }) {
  return page.evaluate(
    ({ isCoverArg, coverAllowArg, collectBoxesArg }) => {
      const effectiveOpacity = (el) => {
        let cur = el, op = 1;
        while (cur && cur.nodeType === 1) {
          const cs = getComputedStyle(cur);
          if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return 0;
          op *= parseFloat(cs.opacity || '1');
          if (op <= 0) return 0;
          cur = cur.parentElement;
        }
        return op;
      };

      const brokenImages = [];
      for (const img of document.querySelectorAll('img')) {
        if (img.closest('dialog:not([open])') || effectiveOpacity(img) === 0) continue;
        if (!img.complete || img.naturalWidth === 0) {
          brokenImages.push(img.getAttribute('src') || img.id || 'img');
        }
      }
      if (!collectBoxesArg) return { boxes: [], brokenImages };

      // Resolve any CSS color (including oklch(), lab(), color(display-p3 ...)) via 1x1 canvas
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const resolveRgba = (cssColor, extraOp = 1) => {
        const s = String(cssColor);
        ctx.fillStyle = '#010203';
        ctx.fillStyle = s;
        if (ctx.fillStyle === '#010203') {
          ctx.fillStyle = '#040506';
          ctx.fillStyle = s;
          if (ctx.fillStyle === '#040506') return s;
        }
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, aByte] = ctx.getImageData(0, 0, 1, 1).data;
        const a = Math.max(0, Math.min(1, (aByte / 255) * extraOp));
        return a >= 0.999 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(4))})`;
      };

      if (Array.isArray(window.__QA_TEXT_BOXES__) && window.__QA_TEXT_BOXES__.length > 0) {
        return {
          brokenImages,
          boxes: window.__QA_TEXT_BOXES__.map(({ opacity, ...box }) => ({
            ...box,
            color: resolveRgba(box.color, opacity ?? 1),
            allowBusyBg: Boolean(
              box.allowBusyBg ||
                (isCoverArg && coverAllowArg && /cover|hero|title|h1/i.test(String(box.label || '')))
            ),
          })),
        };
      }

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const selector =
        'h1, h2, h3, h4, p, a, button, li, figcaption, address, .cover-title, .brand-mark, [data-qa-text]';
      const boxes = [];

      for (const el of document.querySelectorAll(selector)) {
        if (el.closest('dialog:not([open])')) continue;
        const text = (el.innerText || el.textContent || '').trim();
        if (!text) continue;
        const hasDirectText = Array.from(el.childNodes).some(
          (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim().length > 0
        );
        if (
          el.querySelector('h1, h2, h3, p, button, a') &&
          !hasDirectText &&
          !el.hasAttribute('data-qa-text')
        ) {
          continue;
        }
        const effOp = effectiveOpacity(el);
        if (effOp < 0.25) continue;

        const r = el.getBoundingClientRect();
        if (
          r.width < 4 || r.height < 4 ||
          r.right <= 0 || r.left >= vw || r.bottom <= 0 || r.top >= vh
        ) {
          continue;
        }

        const cs = getComputedStyle(el);
        const tag = el.tagName.toLowerCase();
        const x0 = Math.max(0, Math.round(r.left));
        const y0 = Math.max(0, Math.round(r.top));
        const x1 = Math.min(vw, Math.round(r.right));
        const y1 = Math.min(vh, Math.round(r.bottom));
        if (x1 - x0 < 4 || y1 - y0 < 4) continue;

        boxes.push({
          label: el.getAttribute('data-qa-label') || `${tag}: ${text.replace(/\s+/g, ' ').slice(0, 36)}`,
          color: resolveRgba(cs.color, effOp),
          fontSize: parseFloat(cs.fontSize || '16'),
          fontWeight: parseInt(cs.fontWeight || '400', 10) || 400,
          x0, y0, x1, y1,
          allowBusyBg: Boolean(
            isCoverArg && coverAllowArg && (tag === 'h1' || el.classList.contains('cover-title'))
          ),
        });
      }
      return { boxes, brokenImages };
    },
    { isCoverArg: isCoverBeat, coverAllowArg: coverAllowBusyBg, collectBoxesArg: collectBoxes }
  );
}

async function captureFrame(context, summary, opts, {
  tag, viewportLabel, url, pNum, outBoxesJson = null, isCoverBeat = false, emulateReducedMotion = false,
}) {
  const outPng = path.join(opts.outDir, `${tag}.png`);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  try {
    if (emulateReducedMotion) await page.emulateMedia({ reducedMotion: 'reduce' });
    const resp = await page.goto(url, { waitUntil: 'networkidle', timeout: opts.waitTimeoutMs });
    if (!resp || !resp.ok()) {
      const msg = `HTTP ${resp ? resp.status() : 'no-response'} for ${url}`;
      errors.push(msg);
      console.error(`  [FAIL] ${tag}: ${msg}`);
      summary.pageErrors.push({ tag, errors });
      summary.allPassed = false;
      return { outPng, boxes: null };
    }
    await page.waitForSelector('#screenshot-ready', { state: 'attached', timeout: opts.waitTimeoutMs });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

    await page.screenshot({ path: outPng, fullPage: false, animations: 'disabled' });
    const { boxes, brokenImages } = await extractPageDiagnostics(page, {
      isCoverBeat,
      coverAllowBusyBg: opts.coverAllowBusyBg,
      collectBoxes: Boolean(outBoxesJson),
    });
    for (const src of brokenImages) errors.push(`Broken visible image: ${src}`);
    if (outBoxesJson) {
      await fsp.writeFile(
        outBoxesJson,
        JSON.stringify({ url, viewport: page.viewportSize(), boxes }, null, 2),
        'utf8'
      );
    }

    summary.captures.push({ tag, viewport: viewportLabel, p: pNum, png: outPng, boxCount: boxes.length });
    if (errors.length > 0) {
      summary.pageErrors.push({ tag, errors });
      summary.allPassed = false;
    }
    return { outPng, boxes };
  } finally {
    await page.close();
  }
}

async function main() {
  const opts = parseCli(process.argv.slice(2));
  await fsp.mkdir(opts.outDir, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const summary = { captures: [], contrastAudits: [], pageErrors: [], allPassed: true };

  try {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 1,
      });
      const vpLabel = `${vp.width}x${vp.height}`;
      try {
        for (const pStr of opts.chapters) {
          const pNum = Number(pStr);
          const tag = `qa_${vp.name}_p${fmtP(pNum)}`;
          const { outPng, boxes } = await captureFrame(context, summary, opts, {
            tag,
            viewportLabel: vpLabel,
            url: buildUrl(opts.url, { screenshot: 1, p: pStr }),
            pNum,
            outBoxesJson: path.join(opts.outDir, `${tag}_boxes.json`),
            isCoverBeat: pNum < (opts.transitions[0]?.start ?? 0.1),
          });

          if (boxes && !opts.skipContrast && vp.auditContrast) {
            if (boxes.length === 0) {
              summary.contrastAudits.push({
                tag, viewport: vpLabel, p: pNum, passed: false, regionCount: 0,
                reason: 'No visible text boxes found.',
              });
              console.error(`  [FAIL] ${tag}: 0 visible text boxes found.`);
              summary.allPassed = false;
            } else {
              const audit = await checkPixelContrast(outPng, boxes, { maxLumaStd: opts.maxLumaStd });
              summary.contrastAudits.push({
                tag, viewport: vpLabel, p: pNum, passed: audit.passed, regionCount: boxes.length,
              });
              if (!audit.passed) summary.allPassed = false;
            }
          }
        }

        if (vp.name === '1610') {
          for (let i = 0; i < opts.transitions.length; i++) {
            const { start, end } = opts.transitions[i];
            const span = end - start;
            const stops = [
              ['pre', Math.max(0, start - 0.001)],
              ['start', start],
              ['25', start + span * 0.25],
              ['50', start + span * 0.5],
              ['95', start + span * 0.95],
            ];
            for (const [suffix, pVal] of stops) {
              const pFixed = pVal.toFixed(4);
              await captureFrame(context, summary, opts, {
                tag: `qa_1610_t${i + 1}_${suffix}_p${fmtP(pVal)}`,
                viewportLabel: vpLabel,
                url: buildUrl(opts.url, { screenshot: 1, p: pFixed }),
                pNum: Number(pFixed),
              });
            }
          }

          for (const pStr of opts.reducedMotionP) {
            const pNum = Number(pStr);
            await captureFrame(context, summary, opts, {
              tag: `qa_1610_reduced_p${fmtP(pNum)}`,
              viewportLabel: `${vpLabel} (reducedMotion)`,
              url: buildUrl(opts.url, { screenshot: 1, reducedMotion: 1, p: pStr }),
              pNum,
              emulateReducedMotion: true,
            });
          }
        }
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }

  const reportPath = path.join(opts.outDir, 'qa_report.json');
  await fsp.writeFile(reportPath, JSON.stringify(summary, null, 2), 'utf8');
  console.log('\n=== QA SUMMARY ===');
  console.log(`Total captures: ${summary.captures.length}`);
  const passedCount = summary.contrastAudits.filter((a) => a.passed).length;
  console.log(`Contrast audits: ${passedCount}/${summary.contrastAudits.length} passed`);
  console.log(`Page runtime/asset errors: ${summary.pageErrors.length}`);
  console.log(`Report written -> ${reportPath}`);
  if (!summary.allPassed) process.exit(1);
}

main().catch((err) => {
  console.error(`QA runner error: ${err.message}`);
  process.exit(1);
});

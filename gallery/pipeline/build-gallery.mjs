#!/usr/bin/env node
/**
 * build-gallery.mjs — builds the unified SeNARS visual gallery (gallery/index.html)
 * from gallery/verification/visual-report.json and gallery/demonstrations screenshots.
 * One pipeline, one gallery. Replaces the fragmented per-directory outputs.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = process.cwd();
const GALLERY = resolve(root, 'gallery');
const REPORT = join(GALLERY, 'verification', 'visual-report.json');
const COVERAGE = join(GALLERY, 'verification', 'coverage.json');
const DEMOS = join(GALLERY, 'demonstrations');
const OUT = join(GALLERY, 'index.html');

function readReport() {
  if (!existsSync(REPORT)) {
    return { cells: [], status: 'unknown', platform: process.platform };
  }
  const raw = JSON.parse(readFileSync(REPORT, 'utf8'));
  return {
    cells: raw.cells ?? [],
    status: raw.status ?? 'unknown',
    platform: raw.platform ?? process.platform,
  };
}

function readCoverage() {
  if (!existsSync(COVERAGE)) {
    return { total_cells: 0, passed: 0, failed: 0, journeys: 0, groups: {}, platform: process.platform, status: 'unknown' };
  }
  return JSON.parse(readFileSync(COVERAGE, 'utf8'));
}

function listDemos() {
  const byCategory = {};
  if (!existsSync(DEMOS)) return byCategory;

  const walk = (dir, category) => {
    if (!existsSync(dir)) return;
    const files = readdirSync(dir, { withFileTypes: true });
    const imgs = files
      .filter((f) => f.isFile() && f.name.endsWith('.png'))
      .map((f) => ({
        id: f.name.replace(/\.png$/, ''),
        title: f.name
          .replace(/\.png$/, '')
          .replace(/[-_]/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase()),
        path: join(dir, f.name),
      }));
    if (imgs.length > 0) {
      byCategory[category] = imgs;
    }
    for (const f of files) {
      if (f.isDirectory()) {
        walk(join(dir, f.name), category ? `${category}/${f.name}` : f.name);
      }
    }
  };

  walk(join(DEMOS, 'journeys'), 'journeys');
  walk(join(DEMOS, 'capabilities'), 'capabilities');
  walk(join(DEMOS, 'spacegraphjs'), 'spacegraphjs');
  walk(join(DEMOS, 'manual'), 'manual');

  return byCategory;
}

function escapeHtml(text) {
  return text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] ?? c));
}

function relativeFromGallery(target) {
  const abs = resolve(root, target);
  const galleryDir = resolve(root, 'gallery');
  return `../${abs.slice(galleryDir.length + 1)}`;
}

function renderTile(cell, baseHref) {
  const baseline = relativeFromGallery(cell.baseline ?? '');
  const status = cell.status ?? 'passed';
  const isBad = status !== 'passed';
  const group = cell.group ?? 'misc';
  const journey = cell.journey ? ' journey' : '';
  const explain = cell.explain ? `<p class="tile-explain">${escapeHtml(cell.explain)}</p>` : '';
  return `<figure class="tile ${isBad ? 'bad' : 'passed'}${journey}" data-id="${escapeHtml(cell.id)}" data-group="${escapeHtml(group)}">
  <div class="tile-header">
    <span class="badge ${isBad ? 'bad' : 'ok'}">${isBad ? 'failed' : 'passed'}</span>
    <span class="tile-id">#${escapeHtml(cell.id)}</span>
  </div>
  <div class="tile-image">
    <img loading="lazy" src="${baseline}" alt="${escapeHtml(cell.title)}" />
    <div class="tile-overlay">
      <div class="tile-actions">
        <a href="${baseline}" target="_blank" rel="noopener">open</a>
        <button class="copy-id">copy id</button>
      </div>
    </div>
  </div>
  <div class="tile-caption">
    <span class="tile-title">${escapeHtml(cell.title)}</span>${explain}
  </div>
  <div class="tile-links">
    <a href="${baseline}" target="_blank" rel="noopener">baseline</a>
    <a href="${baseHref}#${escapeHtml(cell.id)}">link</a>
  </div>
</figure>`;
}

function render(report, coverage, demos) {
  const cells = report.cells;
  const failed = cells.filter((c) => (c.status ?? 'passed') !== 'passed').length;
  const passed = cells.filter((c) => (c.status ?? 'passed') === 'passed').length;
  const journeys = cells.filter((c) => c.journey);
  const coverageCells = cells.filter((c) => !c.journey);

  // Group coverage cells
  const groups = new Map();
  for (const c of coverageCells) {
    const g = c.group ?? 'misc';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(c);
  }

  const groupOrder = [
    'Journeys', 'Graph', 'Lenses', 'Renderers', 'Layouts', 'Views', 'Overlays',
    'Panels', 'Components', 'States', 'Responsive', 'Fractal', 'Scenarios',
    'Selection', 'Workspace', 'Apps', 'Notebook', 'misc',
  ];

  const groupIntro = {
    Journeys: 'Proven end-to-end capabilities — the paradigm in motion.',
    Graph: 'The reasoning graph under different lenses and shapes.',
    Lenses: 'Same graph, different visual projections (belief, goal, contradiction).',
    Renderers: 'One Workspace rendered by each registered renderer.',
    Layouts: 'Reasoning and conversation layouts that arrange the graph.',
    Views: 'Every view adapter: graph, series, tree, text, code, diff, table.',
    Overlays: 'Surfaces that carry reasoning: explain, artifact, chat, settings, …',
    Panels: 'Docked panels for chat history, search and lens design.',
    Components: 'Standalone widgets such as the contradiction badge.',
    States: 'Shell under loading, disconnection and error states.',
    Responsive: 'The graph at narrow and medium widths.',
    Fractal: 'A node that embeds a live projection of the substrate.',
    Scenarios: 'Named engine scenarios through the real reasoner.',
    Selection: 'Node/edge selection and focus behavior.',
    Workspace: 'Full Workspace compositions and presets.',
    Apps: 'Each surface on its own, as a standalone page.',
    misc: 'Remaining contract cells.',
  };

  const renderGroups = () =>
    [...groupOrder]
      .filter((g) => groups.has(g))
      .map((g) => {
        const list = groups.get(g);
        return `<section id="${g.toLowerCase()}">
  <h2><span class="icon">▸</span>${escapeHtml(g)} <small>${list.length}</small></h2>
  <p class="section-intro">${escapeHtml(groupIntro[g] ?? '')}</p>
  <div class="grid">${list.map((c) => renderTile(c, '#')).join('\n')}</div>
</section>`;
      })
      .join('\n');

  // Render demonstration sections
  const renderDemos = () => {
    const sections = [];
    for (const [category, items] of Object.entries(demos)) {
      const title = category.charAt(0).toUpperCase() + category.slice(1);
      sections.push(`<section id="demo-${category}">
  <h2><span class="icon">⬡</span>${title} <small>${items.length}</small></h2>
  <p class="section-intro">Capability screenshots from ${escapeHtml(category)}.</p>
  <div class="grid">${items.map((item) => {
        const rel = relativeFromGallery(item.path);
        return `<figure class="tile">
  <div class="tile-image">
    <img loading="lazy" src="${rel}" alt="${escapeHtml(item.title)}" />
  </div>
  <div class="tile-caption">
    <span class="tile-title">${escapeHtml(item.title)}</span>
    <p class="tile-explain manual-label">${escapeHtml(category)}</p>
  </div>
</figure>`;
      }).join('\n')}</div>
</section>`);
    }
    return sections.join('\n');
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>SeNARS — Visual Gallery & Verification</title>
<link rel="stylesheet" href="../assets/gallery.css" />
</head>
<body>
<header>
  <div class="header-top">
    <div class="logo">SeNARS</div>
    <div class="subtitle">One substrate · many projections · recursively embeddable · LoD-scaled</div>
  </div>
  <div class="status-bar">
    <span class="status-pill"><span class="dot"></span> ${escapeHtml(coverage.status)}</span>
    <div class="stats">
      <div class="stat"><span class="label">verification cells</span><span class="value ok">${coverage.passed}/${coverage.total_cells}</span></div>
      <div class="stat"><span class="label">journeys</span><span class="value">${coverage.journeys}</span></div>
      <div class="stat"><span class="label">coverage groups</span><span class="value">${Object.keys(coverage.groups).length}</span></div>
      <div class="stat"><span class="label">platform</span><span class="value">${escapeHtml(coverage.platform)}</span></div>
    </div>
  </div>
</header>
<nav>
  <a href="#journeys" class="nav-link active">Journeys</a>
  <a href="#demonstrations" class="nav-link">Demonstrations</a>
  <a href="#verification" class="nav-link">Verification</a>
  <a href="#spacegraphjs" class="nav-link">SpaceGraphJS</a>
</nav>
<div class="container">
  <section id="journeys">
    <h2><span class="icon">▸</span>Journeys <small>${journeys.length}</small></h2>
    <div class="journeys-hero">
      <h3>The paradigm proven end to end</h3>
      <p>These journeys prove the SeNARS paradigm: the live chat⇄graph loop, the fractal node body that embeds a
      live projection of the substrate, and the overlays that carry reasoning. Every journey is a committed visual
      baseline verified by the Playwright regression suite.</p>
    </div>
    <div class="grid">${journeys.map((c) => renderTile(c, '#journeys')).join('\n')}</div>
  </section>

  <section id="demonstrations">
    <h2><span class="icon">⬡</span>Demonstrations <small>${Object.values(demos).reduce((a, b) => a + b.length, 0)}</small></h2>
    <p class="section-intro">Attractive capability demonstrations drawn from manual captures, SpaceGraphJS engine output, and demo runs.</p>
    ${renderDemos()}
  </section>

  <section id="verification">
    <h2><span class="icon">▮</span>Verification <small>${coverageCells.length}</span></h2>
    <p class="section-intro">Committed visual regression baselines from the Playwright test suite. Every cell below is a
    contract requirement — the coverage gate fails the moment a registered surface lacks a baseline.</p>
    <div class="coverage-grid">
      ${Object.entries(coverage.groups)
        .map(([g, n]) => `<div class="coverage-card"><div class="group">${escapeHtml(g)}</div><div class="count">${n}</div></div>`)
        .join('\n')}
    </div>
    ${renderGroups()}
  </section>
</div>
<footer>
  SeNARS Visual Gallery · verification cells from Playwright · demonstrations from manual + engine captures ·
  generated ${new Date().toISOString().slice(0, 10)}
</footer>
<script src="../assets/gallery.js"></script>
</body>
</html>`;
}

function main() {
  mkdirSync(GALLERY, { recursive: true });
  const report = readReport();
  const coverage = readCoverage();
  const demos = listDemos();
  const html = render(report, coverage, demos);
  writeFileSync(OUT, html);
  const demoTotal = Object.values(demos).reduce((a, b) => a + b.length, 0);
  console.log(
    `Gallery built: ${coverage.total_cells} verification cells · ${coverage.journeys} journeys · ` +
    `${demoTotal} demo images → gallery/index.html`
  );
}

main();

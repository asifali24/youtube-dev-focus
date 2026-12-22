'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

test('manifest.json is valid Manifest V3 and strictly scoped to youtube.com', () => {
  const manifestPath = path.join(ROOT, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.name && manifest.version);
  assert.deepEqual(manifest.host_permissions, ['*://*.youtube.com/*']);
  assert.equal(manifest.content_scripts.length, 1);
  assert.deepEqual(manifest.content_scripts[0].matches, ['*://*.youtube.com/*']);

  // Verify every referenced file exists
  const dnrPaths =
    manifest.declarative_net_request && Array.isArray(manifest.declarative_net_request.rule_resources)
      ? manifest.declarative_net_request.rule_resources.map((r) => r.path)
      : [];

  const filesToCheck = [
    manifest.action.default_popup,
    manifest.background.service_worker,
    ...dnrPaths,
    ...manifest.content_scripts[0].css,
    ...manifest.content_scripts[0].js,
    ...Object.values(manifest.icons),
    ...Object.values(manifest.action.default_icon)
  ];

  for (const rel of filesToCheck) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `Missing file referenced in manifest.json: ${rel}`);
  }
});

test('all PNG icons have valid PNG headers and exact dimensions', () => {
  const expectedSizes = {
    'icons/icon16.png': 16,
    'icons/icon48.png': 48,
    'icons/icon128.png': 128
  };

  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  for (const [rel, size] of Object.entries(expectedSizes)) {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    assert.ok(buf.subarray(0, 8).equals(pngMagic), `${rel} is not a valid PNG`);
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    assert.equal(width, size, `${rel} width should be ${size}`);
    assert.equal(height, size, `${rel} height should be ${size}`);
  }
});

test('all source JavaScript files parse cleanly with zero syntax errors', () => {
  const jsFiles = [
    'src/shared/topics.js',
    'src/shared/matcher.js',
    'src/shared/storage.js',
    'src/content/dom-filter.js',
    'src/content/ad-blocker.js',
    'src/content/content.js',
    'src/background/service-worker.js',
    'src/popup/popup.js'
  ];

  for (const rel of jsFiles) {
    const abs = path.join(ROOT, rel);
    const code = fs.readFileSync(abs, 'utf8');
    assert.doesNotThrow(() => new vm.Script(code, { filename: rel }), `Syntax error in ${rel}`);
  }
});

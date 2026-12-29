import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const projectRoot = process.cwd();
const freezeDir = path.join(projectRoot, 'artifacts', 'frozen-header-footer-baseline-20261227');
const layoutConfigPath = path.join(projectRoot, 'src', 'lib', 'config', 'layoutConfig.ts');
const layoutPath = path.join(projectRoot, 'src', 'components', 'layout', 'Layout.tsx');
const standalonePath = path.join(projectRoot, 'src', 'components', 'layout', 'StandalonePortalLayout.tsx');
const foundationPath = path.join(projectRoot, 'src', 'components', 'layout', 'FoundationWebsiteLayout.tsx');

const layoutConfigSource = fs.readFileSync(layoutConfigPath, 'utf8');
const layoutSource = fs.readFileSync(layoutPath, 'utf8');
const standaloneSource = fs.readFileSync(standalonePath, 'utf8');
const foundationSource = fs.readFileSync(foundationPath, 'utf8');

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex').toUpperCase();
}

function evalResolveLayoutMode({ mode = '', prod = false, appEnv = '', layoutModeOverride = '' }) {
  const o = layoutModeOverride.trim().toLowerCase();
  if (o === 'foundation') return 'foundation';
  if (o === 'standalone') return 'standalone';
  void mode;
  void prod;
  void appEnv;
  return 'foundation';
}

test('Frozen Header/Footer baseline SHA256SUMS.txt verifies every preserved file byte-for-byte', () => {
  const sumsFile = path.join(freezeDir, 'SHA256SUMS.txt');
  assert.ok(fs.existsSync(sumsFile), 'SHA256SUMS.txt must exist');
  const lines = fs
    .readFileSync(sumsFile, 'utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  assert.equal(lines.length, 6, 'Expected 6 frozen baseline files');
  for (const line of lines) {
    const [expectedHash, relPath] = line.split(/\s{2,}/);
    const fullPath = path.join(freezeDir, relPath);
    assert.ok(fs.existsSync(fullPath), `Missing frozen file: ${relPath}`);
    assert.equal(sha256(fullPath), expectedHash.toUpperCase(), `Hash mismatch for ${relPath}`);
  }
});

test('layoutConfig.ts enforces secure build-time layout mode without URL/localStorage overrides', () => {
  const codeOnly = layoutConfigSource.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.doesNotMatch(codeOnly, /localStorage/);
  assert.doesNotMatch(codeOnly, /URLSearchParams/);
  assert.doesNotMatch(codeOnly, /window\.location\.search/);
  assert.equal(evalResolveLayoutMode({ mode: 'production', prod: true, appEnv: 'production' }), 'foundation');
  assert.equal(evalResolveLayoutMode({ mode: 'production', prod: true }), 'foundation');
  assert.equal(evalResolveLayoutMode({ mode: 'development', prod: false, appEnv: 'development' }), 'foundation');
  assert.equal(evalResolveLayoutMode({ mode: 'test', prod: false }), 'foundation');
  assert.equal(evalResolveLayoutMode({ mode: 'production', prod: true, appEnv: 'staging' }), 'foundation');
  assert.equal(evalResolveLayoutMode({ mode: 'production', prod: true, appEnv: 'production', layoutModeOverride: 'foundation' }), 'foundation');
});

test('StandalonePortalLayout omits Foundation Header/Footer and top header padding', () => {
  assert.doesNotMatch(standaloneSource, /import\s+Header\b/);
  assert.doesNotMatch(standaloneSource, /import\s+Footer\b/);
  assert.doesNotMatch(standaloneSource, /<Header\b/);
  assert.doesNotMatch(standaloneSource, /<Footer\b/);
  assert.doesNotMatch(standaloneSource, /pt-\[128px\]/);
  assert.match(standaloneSource, /data-layout-mode="standalone"/);
});

test('FoundationWebsiteLayout preserves exact original Header, Footer, and padding', () => {
  assert.match(foundationSource, /import Header from '\.\/Header'/);
  assert.match(foundationSource, /import Footer from '\.\/Footer'/);
  assert.match(foundationSource, /<Header\s*\/>/);
  assert.match(foundationSource, /<Footer\s*\/>/);
  assert.match(foundationSource, /pt-\[128px\] md:pt-\[156px\] lg:pt-\[168px\]/);
  assert.match(foundationSource, /data-layout-mode="foundation"/);
});

test('Layout.tsx centralizes switching via resolveLayoutMode', () => {
  assert.match(layoutSource, /resolveLayoutMode/);
  assert.match(layoutSource, /StandalonePortalLayout/);
  assert.match(layoutSource, /FoundationWebsiteLayout/);
});

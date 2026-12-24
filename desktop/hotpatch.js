'use strict';

/**
 * GlyphBill Desktop — SHA-256 Verified OTA Hot-Patcher & GitHub Releases Update Checker
 * Modeled on GlyphBook's battle-tested crash-guard hotpatch engine.
 */

const fs = require('fs');
const https = require('https');
const path = require('path');
const crypto = require('crypto');

const REPO_OWNER = 'sriranjit';
const REPO_NAME = 'glyphbill';

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function parseSemver(v) {
  return String(v || '0')
    .replace(/^v/i, '')
    .split('-')[0]
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
}

function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da !== db) return da > db ? 1 : -1;
  }
  return 0;
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    https
      .get(
        url,
        {
          headers: {
            'User-Agent': 'GlyphBill-Desktop',
            Accept: 'application/vnd.github+json',
          },
        },
        (res) => {
          let data = '';
          res.on('data', (chunk) => (data += chunk));
          res.on('end', () => {
            if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
              try {
                resolve(JSON.parse(data));
              } catch (e) {
                reject(e);
              }
            } else {
              reject(new Error(`GitHub API HTTP ${res.statusCode}`));
            }
          });
        },
      )
      .on('error', reject);
  });
}

function createHotPatchManager({ userDataDir, appVersion }) {
  const activeVersionDir = path.join(userDataDir, 'patches', String(appVersion));
  const metaPath = path.join(activeVersionDir, 'patch-meta.json');

  function getActiveDistIndex() {
    try {
      if (!fs.existsSync(metaPath)) return null;
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      if (meta.version !== appVersion || (Number(meta.bootFailures) || 0) >= 2) {
        fs.rmSync(activeVersionDir, { recursive: true, force: true });
        return null;
      }
      const indexFile = path.join(activeVersionDir, 'index.html');
      if (!fs.existsSync(indexFile)) return null;
      for (const [rel, expectedHash] of Object.entries(meta.files || {})) {
        const full = path.resolve(activeVersionDir, rel);
        if (!full.startsWith(path.resolve(activeVersionDir) + path.sep) || !fs.existsSync(full)) return null;
        if (sha256Buffer(fs.readFileSync(full)) !== String(expectedHash).toLowerCase()) return null;
      }
      meta.bootFailures = (Number(meta.bootFailures) || 0) + 1;
      fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf8');
      return indexFile;
    } catch {
      return null;
    }
  }

  function markBootHealthy() {
    try {
      if (!fs.existsSync(metaPath)) return;
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      if (meta.bootFailures) {
        meta.bootFailures = 0;
        fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf8');
      }
    } catch {}
  }

  async function checkForUpdates() {
    try {
      const rel = await fetchJson(`https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`);
      const latestVersion = String(rel.tag_name || '').replace(/^v/i, '');
      const hasUpdate = latestVersion ? compareSemver(latestVersion, appVersion) > 0 : false;
      return {
        ok: true,
        currentVersion: appVersion,
        latestVersion,
        hasUpdate,
        releaseUrl: rel.html_url || `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`,
        notes: rel.body || '',
      };
    } catch (err) {
      return { ok: false, currentVersion: appVersion, error: String(err.message || err) };
    }
  }

  return { getActiveDistIndex, markBootHealthy, checkForUpdates };
}

module.exports = { createHotPatchManager };

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const https = require('node:https');
const { execFile } = require('node:child_process');

const MAX_CRX_BYTES = 40 * 1024 * 1024;
const MAX_EXTRACT_ENTRIES = 4096;
const MAX_EXTRACT_BYTES = 150 * 1024 * 1024;
const ALLOWED_WEBSTORE_HOST_RE = /^(?:clients2\.google\.com|(?:[a-z0-9-]+\.)*(?:googleusercontent\.com|gvt1\.com|google\.com))$/i;
const POWERSHELL_EXE = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const EXT_ID_RE = /^[a-p]{32}$/;

function parseChromeWebStoreId(input) {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (EXT_ID_RE.test(trimmed.toLowerCase())) return trimmed.toLowerCase();
  let u;
  try { u = new URL(trimmed); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const host = u.hostname.toLowerCase();
  const isStore = host === 'chromewebstore.google.com' ||
    (host === 'chrome.google.com' && u.pathname.startsWith('/webstore'));
  if (!isStore) return null;
  const parts = u.pathname.split('/').filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    const seg = parts[i].toLowerCase();
    if (EXT_ID_RE.test(seg)) return seg;
  }
  return null;
}

function stripCrxHeader(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) {
    throw new Error('Fichier CRX/ZIP invalide ou tronqué');
  }
  // Plain ZIP archive
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    return buf;
  }
  // CRX2 / CRX3 header magic "Cr24"
  if (buf.subarray(0, 4).toString('ascii') !== 'Cr24') {
    throw new Error('Format non reconnu (attendu : CRX2, CRX3 ou ZIP)');
  }
  const version = buf.readUInt32LE(4);
  let zipOffset = -1;
  if (version === 2) {
    if (buf.length < 16) throw new Error('En-tête CRX2 tronqué');
    const pubKeyLen = buf.readUInt32LE(8);
    const sigLen = buf.readUInt32LE(12);
    zipOffset = 16 + pubKeyLen + sigLen;
  } else if (version === 3) {
    if (buf.length < 12) throw new Error('En-tête CRX3 tronqué');
    const headerSize = buf.readUInt32LE(8);
    zipOffset = 12 + headerSize;
  } else {
    throw new Error(`Version CRX non prise en charge : ${version}`);
  }
  if (zipOffset < 0 || zipOffset + 22 > buf.length) {
    throw new Error('Décalage ZIP invalide dans le fichier CRX');
  }
  const slice = buf.subarray(zipOffset);
  if (slice[0] !== 0x50 || slice[1] !== 0x4b || slice[2] !== 0x03 || slice[3] !== 0x04) {
    throw new Error('Archive ZIP introuvable après l’en-tête CRX');
  }
  return slice;
}

function downloadUrlWithRedirects(urlStr, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    let parsed;
    try { parsed = new URL(urlStr); } catch { return reject(new Error('URL invalide')); }
    if (parsed.protocol !== 'https:') return reject(new Error('Seul HTTPS est autorisé'));
    if (!ALLOWED_WEBSTORE_HOST_RE.test(parsed.hostname)) return reject(new Error('Hôte de redirection non autorisé'));
    const req = https.get(parsed, {
      timeout: 20000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
      }
    }, res => {
      const code = res.statusCode || 0;
      if ([301, 302, 303, 307, 308].includes(code) && res.headers.location) {
        res.resume();
        if (redirectsLeft <= 0) return reject(new Error('Trop de redirections'));
        let nextUrl;
        try { nextUrl = new URL(res.headers.location, parsed).href; } catch { return reject(new Error('Redirection invalide')); }
        return resolve(downloadUrlWithRedirects(nextUrl, redirectsLeft - 1));
      }
      if (code !== 200) {
        res.resume();
        return reject(new Error(`Erreur HTTP ${code} lors du téléchargement`));
      }
      const chunks = [];
      let total = 0;
      res.on('data', chunk => {
        total += chunk.length;
        if (total > MAX_CRX_BYTES) {
          req.destroy();
          return reject(new Error('Archive d’extension trop volumineuse (> 40 Mo)'));
        }
        chunks.push(chunk);
      });
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    });
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Délai dépassé lors du téléchargement'));
    });
    req.on('error', reject);
  });
}

async function downloadWebStoreCrx(extId, chromeVersion = '130.0.0.0') {
  const cleanId = parseChromeWebStoreId(extId);
  if (!cleanId) throw new Error('Identifiant ou URL Chrome Web Store invalide');
  const ver = typeof chromeVersion === 'string' && /^\d+(?:\.\d+){0,3}$/.test(chromeVersion)
    ? chromeVersion
    : '130.0.0.0';
  const url = `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=${encodeURIComponent(ver)}&acceptformat=crx2,crx3&x=id%3D${encodeURIComponent(cleanId)}%26uc`;
  return await downloadUrlWithRedirects(url, 5);
}

function runPowerShellExtract(zipPath, destDir) {
  return new Promise((resolve, reject) => {
    const psScript = [
      "$ErrorActionPreference = 'Stop'",
      'Add-Type -AssemblyName System.IO.Compression.FileSystem',
      '$zipPath = $env:AERO_EXT_ZIP',
      '$destRoot = [System.IO.Path]::GetFullPath($env:AERO_EXT_DEST)',
      '$sep = [System.IO.Path]::DirectorySeparatorChar',
      'if (-not $destRoot.EndsWith($sep)) { $destPrefix = $destRoot + $sep } else { $destPrefix = $destRoot }',
      'New-Item -ItemType Directory -Force -Path $destRoot | Out-Null',
      '$zip = [System.IO.Compression.ZipFile]::OpenRead($zipPath)',
      'try {',
      `  $maxEntries = ${MAX_EXTRACT_ENTRIES}`,
      `  $maxBytes = [int64]${MAX_EXTRACT_BYTES}`,
      '  $entryCount = 0',
      '  $totalBytes = [int64]0',
      '  $buffer = New-Object byte[] 65536',
      '  foreach ($entry in $zip.Entries) {',
      '    $entryCount++',
      '    if ($entryCount -gt $maxEntries) { throw "Trop de fichiers dans l’archive ($maxEntries max)" }',
      '    $raw = $entry.FullName',
      '    if ([string]::IsNullOrEmpty($raw)) { continue }',
      '    if ($raw.StartsWith("/") -or $raw.StartsWith("\\") -or $raw -match "^[a-zA-Z]:") { throw "Chemin ZIP interdit: $raw" }',
      '    $rel = $raw -replace "/", $sep',
      '    $target = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($destRoot, $rel))',
      '    if (-not $target.StartsWith($destPrefix, [System.StringComparison]::OrdinalIgnoreCase) -and $target -ne $destRoot) { throw "Zip-slip détecté: $raw" }',
      '    if ($raw.EndsWith("/") -or $raw.EndsWith("\\")) {',
      '      New-Item -ItemType Directory -Force -Path $target | Out-Null',
      '      continue',
      '    }',
      '    $parent = [System.IO.Path]::GetDirectoryName($target)',
      '    if ($parent -and -not (Test-Path $parent)) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }',
      '    $inStream = $entry.Open()',
      '    $outStream = [System.IO.File]::Create($target)',
      '    try {',
      '      while (($read = $inStream.Read($buffer, 0, $buffer.Length)) -gt 0) {',
      '        $totalBytes += $read',
      '        if ($totalBytes -gt $maxBytes) { throw "Archive décompressée trop volumineuse (> 150 Mo)" }',
      '        $outStream.Write($buffer, 0, $read)',
      '      }',
      '    } finally {',
      '      $outStream.Dispose()',
      '      $inStream.Dispose()',
      '    }',
      '  }',
      '} finally {',
      '  $zip.Dispose()',
      '}'
    ].join('\n');

    const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
    execFile(
      POWERSHELL_EXE,
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
      {
        env: { ...process.env, AERO_EXT_ZIP: zipPath, AERO_EXT_DEST: destDir },
        windowsHide: true,
        timeout: 30000,
        maxBuffer: 2 * 1024 * 1024
      },
      (err, _stdout, stderr) => {
        if (err) {
          const msg = (stderr || err.message || 'Extraction impossible').trim();
          return reject(new Error(msg));
        }
        resolve();
      }
    );
  });
}

function findManifestDir(rootDir) {
  if (fs.existsSync(path.join(rootDir, 'manifest.json'))) return rootDir;
  const entries = fs.readdirSync(rootDir, { withFileTypes: true }).filter(d => d.isDirectory());
  if (entries.length === 1) {
    const candidate = path.join(rootDir, entries[0].name);
    if (fs.existsSync(path.join(candidate, 'manifest.json'))) return candidate;
  }
  return null;
}

async function extractZipSafe(zipBuf, destDir) {
  if (!Buffer.isBuffer(zipBuf) || zipBuf.length < 22) {
    throw new Error('Archive ZIP invalide');
  }
  const tmpZip = path.join(os.tmpdir(), `aero-ext-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.zip`);
  fs.rmSync(destDir, { recursive: true, force: true });
  fs.mkdirSync(destDir, { recursive: true });
  fs.writeFileSync(tmpZip, zipBuf);
  try {
    await runPowerShellExtract(tmpZip, destDir);
  } catch (err) {
    fs.rmSync(destDir, { recursive: true, force: true });
    throw err;
  } finally {
    try { fs.unlinkSync(tmpZip); } catch {}
  }
  const manifestDir = findManifestDir(destDir);
  if (!manifestDir) {
    fs.rmSync(destDir, { recursive: true, force: true });
    throw new Error('manifest.json introuvable dans l’archive');
  }
  return manifestDir;
}

module.exports = {
  parseChromeWebStoreId,
  stripCrxHeader,
  downloadWebStoreCrx,
  extractZipSafe
};

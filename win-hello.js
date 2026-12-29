'use strict';

const { execFile } = require('node:child_process');
const path = require('node:path');

const POWERSHELL_EXE = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

const DEFAULT_REASON = 'Déverrouiller les mots de passe Aero';
const AVAILABILITY_CACHE_MS = 30 * 1000;

let cachedAvailability = null;
let cachedAt = 0;
let activePrompt = null;

function sanitizeReason(raw) {
  const cleaned = String(raw || '')
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
  return cleaned || DEFAULT_REASON;
}

function encodePowerShell(script) {
  return Buffer.from(script, 'utf16le').toString('base64');
}

function runPowerShell(script, timeoutMs) {
  return new Promise((resolve, reject) => {
    const encoded = encodePowerShell(script);
    execFile(
      POWERSHELL_EXE,
      ['-NoProfile', '-NonInteractive', '-Sta', '-EncodedCommand', encoded],
      { windowsHide: true, timeout: timeoutMs, maxBuffer: 64 * 1024 },
      (err, stdout) => {
        if (err) return reject(err);
        resolve(String(stdout || '').trim());
      }
    );
  });
}

function checkWindowsHelloAvailability({ force = false } = {}) {
  if (process.platform !== 'win32') {
    return Promise.resolve({ available: false, status: 'Unsupported' });
  }
  if (!force && cachedAvailability && Date.now() - cachedAt < AVAILABILITY_CACHE_MS) {
    return Promise.resolve(cachedAvailability);
  }
  const script = [
    '$ErrorActionPreference = "Stop"',
    'Add-Type -AssemblyName System.Runtime.WindowsRuntime',
    '$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq \'AsTask\' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq \'IAsyncOperation`1\' })[0]',
    '$ucv = [Windows.Security.Credentials.UI.UserConsentVerifier,Windows.Security.Credentials.UI,ContentType=WindowsRuntime]',
    '$op = $ucv::CheckAvailabilityAsync()',
    '$t = $asTask.MakeGenericMethod([Windows.Security.Credentials.UI.UserConsentVerifierAvailability]).Invoke($null, @($op))',
    '$t.Wait()',
    'Write-Output $t.Result.ToString()'
  ].join('\n');

  return runPowerShell(script, 10000)
    .then(out => {
      const status = out.split(/\r?\n/).pop()?.trim() || 'NotConfiguredForUser';
      const result = { available: status === 'Available', status };
      cachedAvailability = result;
      cachedAt = Date.now();
      return result;
    })
    .catch(() => {
      const result = { available: false, status: 'Unavailable', transientError: true };
      cachedAvailability = result;
      cachedAt = Date.now();
      return result;
    });
}

function verifyWindowsHello(rawReason) {
  if (process.platform !== 'win32') {
    return Promise.resolve({ verified: false, status: 'Unsupported' });
  }
  if (activePrompt) {
    return Promise.resolve({ verified: false, status: 'DeviceBusy' });
  }
  const reason = sanitizeReason(rawReason);
  const b64Reason = Buffer.from(reason, 'utf8').toString('base64');
  const script = [
    '$ErrorActionPreference = "Stop"',
    'Add-Type -AssemblyName System.Runtime.WindowsRuntime',
    '$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq \'AsTask\' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq \'IAsyncOperation`1\' })[0]',
    '$ucv = [Windows.Security.Credentials.UI.UserConsentVerifier,Windows.Security.Credentials.UI,ContentType=WindowsRuntime]',
    `$msg = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String("${b64Reason}"))`,
    '$op = $ucv::RequestVerificationAsync($msg)',
    '$t = $asTask.MakeGenericMethod([Windows.Security.Credentials.UI.UserConsentVerificationResult]).Invoke($null, @($op))',
    '$t.Wait()',
    'Write-Output $t.Result.ToString()'
  ].join('\n');

  activePrompt = runPowerShell(script, 45000)
    .then(out => {
      const status = out.split(/\r?\n/).pop()?.trim() || 'Canceled';
      return { verified: status === 'Verified', status };
    })
    .catch(() => ({ verified: false, status: 'Canceled' }))
    .finally(() => { activePrompt = null; });

  return activePrompt;
}

module.exports = {
  sanitizeReason,
  checkWindowsHelloAvailability,
  verifyWindowsHello
};

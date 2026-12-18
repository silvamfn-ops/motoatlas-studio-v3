const PIN_HASH_KEY = 'motoatlas_vault_pin_hash';
const OFFLINE_CACHE_PREFIX = 'motoatlas_sec_';

async function sha256Hex(text) {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveAesKey(passphrase, salt) {
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 100000,
      hash: 'SHA-256'
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function setSecurityPin(pin) {
  const hash = await sha256Hex(`motoatlas_salt_${pin}`);
  localStorage.setItem(PIN_HASH_KEY, hash);
}

export function hasSecurityPin() {
  return Boolean(localStorage.getItem(PIN_HASH_KEY));
}

export async function verifySecurityPin(pin) {
  const stored = localStorage.getItem(PIN_HASH_KEY);
  if (!stored) return true;
  const candidate = await sha256Hex(`motoatlas_salt_${pin}`);
  return stored === candidate;
}

export async function saveEncryptedSnapshot(keyName, payloadObject, secretPhrase = 'motoatlas-local-key') {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aesKey = await deriveAesKey(secretPhrase, salt);

  const encoded = new TextEncoder().encode(JSON.stringify(payloadObject));
  const cipherBuffer = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, encoded);

  const bundle = {
    salt: Array.from(salt),
    iv: Array.from(iv),
    cipher: Array.from(new Uint8Array(cipherBuffer)),
    savedAt: new Date().toISOString()
  };

  localStorage.setItem(`${OFFLINE_CACHE_PREFIX}${keyName}`, JSON.stringify(bundle));
}

export async function loadEncryptedSnapshot(keyName, secretPhrase = 'motoatlas-local-key') {
  const raw = localStorage.getItem(`${OFFLINE_CACHE_PREFIX}${keyName}`);
  if (!raw) return null;

  try {
    const bundle = JSON.parse(raw);
    const salt = new Uint8Array(bundle.salt);
    const iv = new Uint8Array(bundle.iv);
    const cipher = new Uint8Array(bundle.cipher);

    const aesKey = await deriveAesKey(secretPhrase, salt);
    const plainBuffer = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, cipher);
    return JSON.parse(new TextDecoder().decode(plainBuffer));
  } catch {
    return null;
  }
}

export async function createEncryptedTripPackage(tripBundle, passwordOrPin) {
  const secret = (passwordOrPin || '').trim() || 'motoatlas-default-key';
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aesKey = await deriveAesKey(secret, salt);

  const encoded = new TextEncoder().encode(JSON.stringify(tripBundle));
  const cipherBuffer = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, encoded);

  return {
    format: 'MOTOATLAS_STUDIO_ENCRYPTED_TRIP',
    version: '3.0',
    encrypted: true,
    algorithm: 'AES-256-GCM',
    exportedAt: new Date().toISOString(),
    tripTitle: tripBundle.trip?.title || 'Expedição MotoAtlas',
    salt: Array.from(salt),
    iv: Array.from(iv),
    cipher: Array.from(new Uint8Array(cipherBuffer))
  };
}

export async function decryptTripPackage(packageJson, passwordOrPin) {
  if (packageJson?.format !== 'MOTOATLAS_STUDIO_ENCRYPTED_TRIP' || !packageJson?.cipher) {
    throw new Error('Ficheiro inválido: não corresponde a um pacote MotoAtlas Studio.');
  }

  const secret = (passwordOrPin || '').trim() || 'motoatlas-default-key';
  try {
    const salt = new Uint8Array(packageJson.salt);
    const iv = new Uint8Array(packageJson.iv);
    const cipher = new Uint8Array(packageJson.cipher);

    const aesKey = await deriveAesKey(secret, salt);
    const plainBuffer = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, cipher);
    return JSON.parse(new TextDecoder().decode(plainBuffer));
  } catch {
    throw new Error('Palavra-passe ou PIN incorreto para desencriptar este pacote.');
  }
}

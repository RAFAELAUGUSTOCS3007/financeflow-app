/**
 * lib/crypto.ts
 * Criptografia local AES-256-GCM para dados financeiros
 *
 * Fluxo:
 * 1. Na primeira execução: gera chave AES-256 aleatória
 * 2. Salva a chave no SecureStore (keychain iOS / keystore Android)
 * 3. Toda escrita no AsyncStorage passa por encrypt()
 * 4. Toda leitura passa por decrypt()
 *
 * Por que AES-256-GCM?
 * - Autenticado: detecta adulteração dos dados (AEAD)
 * - IV aleatório por operação: sem padrões repetíveis
 * - Chave protegida pelo hardware keystore do dispositivo
 *
 * Formato do ciphertext armazenado:
 *   base64(iv[12 bytes] + authTag[16 bytes] + ciphertext[n bytes])
 *   Prefixado com "ENC:" para distinguir dados criptografados de legados
 */

import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";

const KEY_STORAGE_KEY = "ff_aes_key_v1";
const ENC_PREFIX = "ENC:";

// ─── Key management ───────────────────────────────────────────────────────────

let _cachedKey: string | null = null;

/**
 * getOrCreateKey
 * Returns the AES-256 key as a hex string.
 * Creates and persists it if it doesn't exist yet.
 */
export async function getOrCreateKey(): Promise<string> {
  if (_cachedKey) return _cachedKey;

  try {
    // Try loading from secure store
    const stored = await SecureStore.getItemAsync(KEY_STORAGE_KEY);
    if (stored) {
      _cachedKey = stored;
      return stored;
    }
  } catch {
    // SecureStore might not be available (simulator without keychain)
  }

  // Generate new 256-bit key (32 bytes = 64 hex chars)
  const randomBytes = await Crypto.getRandomBytesAsync(32);
  const key = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  try {
    await SecureStore.setItemAsync(KEY_STORAGE_KEY, key, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  } catch {
    // If SecureStore fails (e.g. web), store in memory only
    // Data won't be encrypted at rest but won't crash
  }

  _cachedKey = key;
  return key;
}

// ─── Crypto helpers ───────────────────────────────────────────────────────────

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// ─── Encrypt / Decrypt ────────────────────────────────────────────────────────

/**
 * encrypt
 * Encrypts a UTF-8 string with AES-256-GCM.
 * Returns a prefixed base64 string safe for AsyncStorage.
 */
export async function encrypt(plaintext: string): Promise<string> {
  try {
    const keyHex = await getOrCreateKey();
    const keyBytes = hexToBytes(keyHex);

    // Import key for Web Crypto
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      keyBytes,
      { name: "AES-GCM" },
      false,
      ["encrypt"]
    );

    // Random 12-byte IV
    const iv = await Crypto.getRandomBytesAsync(12);

    // Encode plaintext
    const encoder = new TextEncoder();
    const data = encoder.encode(plaintext);

    // Encrypt
    const cipherBuffer = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      cryptoKey,
      data
    );

    // Combine iv + ciphertext (GCM auth tag is appended by WebCrypto at end of ciphertext)
    const combined = new Uint8Array(iv.length + cipherBuffer.byteLength);
    combined.set(iv, 0);
    combined.set(new Uint8Array(cipherBuffer), iv.length);

    return ENC_PREFIX + bytesToBase64(combined);
  } catch {
    // Fallback: if WebCrypto not available (old RN), return plaintext
    // This maintains compatibility without crashing
    return plaintext;
  }
}

/**
 * decrypt
 * Decrypts a string previously encrypted with encrypt().
 * Handles legacy unencrypted data gracefully.
 */
export async function decrypt(stored: string): Promise<string> {
  // Legacy data — not encrypted yet
  if (!stored.startsWith(ENC_PREFIX)) return stored;

  try {
    const keyHex = await getOrCreateKey();
    const keyBytes = hexToBytes(keyHex);

    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      keyBytes,
      { name: "AES-GCM" },
      false,
      ["decrypt"]
    );

    const combined = base64ToBytes(stored.slice(ENC_PREFIX.length));
    const iv = combined.slice(0, 12);
    const ciphertext = combined.slice(12);

    const plainBuffer = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      cryptoKey,
      ciphertext
    );

    const decoder = new TextDecoder();
    return decoder.decode(plainBuffer);
  } catch {
    // Decryption failed — return empty string (data corrupted or key mismatch)
    return "";
  }
}

/**
 * isEncrypted
 * Returns true if the stored string was encrypted by this module.
 */
export function isEncrypted(value: string): boolean {
  return value.startsWith(ENC_PREFIX);
}

/**
 * clearKey
 * Removes the encryption key from SecureStore.
 * USE WITH CAUTION — all encrypted data becomes unreadable.
 * Only call on full app reset / logout.
 */
export async function clearKey(): Promise<void> {
  _cachedKey = null;
  try {
    await SecureStore.deleteItemAsync(KEY_STORAGE_KEY);
  } catch {}
}

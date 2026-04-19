/**
 * lib/secure-storage.ts
 * AsyncStorage com criptografia transparente
 *
 * Drop-in replacement para AsyncStorage.
 * Todas as operações de leitura/escrita passam pelo layer de crypto.
 * Componentes não precisam saber que os dados estão criptografados.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { encrypt, decrypt } from "./crypto";

export const SecureStorage = {
  /**
   * setItem — encrypts before writing
   */
  async setItem(key: string, value: string): Promise<void> {
    const encrypted = await encrypt(value);
    await AsyncStorage.setItem(key, encrypted);
  },

  /**
   * getItem — decrypts after reading
   */
  async getItem(key: string): Promise<string | null> {
    const raw = await AsyncStorage.getItem(key);
    if (raw === null) return null;
    return decrypt(raw);
  },

  /**
   * removeItem — passthrough
   */
  async removeItem(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
  },

  /**
   * multiRemove — passthrough
   */
  async multiRemove(keys: string[]): Promise<void> {
    await AsyncStorage.multiRemove(keys);
  },

  /**
   * migrateFromPlaintext
   * One-time migration: reads existing plaintext data,
   * re-encrypts and writes back.
   * Call once during app upgrade.
   */
  async migrateFromPlaintext(keys: string[]): Promise<{ migrated: number; skipped: number }> {
    let migrated = 0;
    let skipped = 0;

    for (const key of keys) {
      try {
        const raw = await AsyncStorage.getItem(key);
        if (!raw) { skipped++; continue; }

        // Already encrypted — skip
        if (raw.startsWith("ENC:")) { skipped++; continue; }

        // Re-encrypt
        const encrypted = await encrypt(raw);
        await AsyncStorage.setItem(key, encrypted);
        migrated++;
      } catch {
        skipped++;
      }
    }

    return { migrated, skipped };
  },
};

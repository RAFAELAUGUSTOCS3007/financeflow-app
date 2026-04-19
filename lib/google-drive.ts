/**
 * Google Drive REST API wrapper
 *
 * Saves the entire FinanceState as a single JSON file inside the
 * "appDataFolder" (a hidden folder only this app can access).
 *
 * No library needed — plain fetch against the Drive v3 REST API.
 */

import { getValidAccessToken } from "./google-auth";

// ─── Constants ────────────────────────────────────────────────────────────────

const DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files";
const FILE_NAME = "financeflow-data.json";
const FILE_SPACE = "appDataFolder";
const MIME_JSON = "application/json";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface SyncMetadata {
  fileId: string;
  modifiedTime: string; // ISO string
  syncedAt: number;     // local Unix ms when we last synced
}

// ─── Find the data file ───────────────────────────────────────────────────────

async function findDataFile(accessToken: string): Promise<{ id: string; modifiedTime: string } | null> {
  const params = new URLSearchParams({
    spaces: FILE_SPACE,
    fields: "files(id,modifiedTime)",
    q:      `name = '${FILE_NAME}'`,
  });

  const res = await fetch(`${DRIVE_FILES_URL}?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const body = await res.text();
    throw new DriveError("Falha ao listar arquivos no Drive", res.status, body);
  }

  const data = await res.json();
  const file = data.files?.[0];
  return file ? { id: file.id, modifiedTime: file.modifiedTime } : null;
}

// ─── Upload (create or update) ────────────────────────────────────────────────

async function uploadFile(
  accessToken: string,
  content: string,
  existingFileId: string | null
): Promise<{ id: string; modifiedTime: string }> {
  const metadata = JSON.stringify({
    name:    FILE_NAME,
    parents: existingFileId ? undefined : [FILE_SPACE],
  });

  const boundary = "ff_boundary_" + Math.random().toString(36).slice(2);
  const body = [
    `--${boundary}`,
    `Content-Type: application/json; charset=UTF-8`,
    "",
    metadata,
    `--${boundary}`,
    `Content-Type: ${MIME_JSON}`,
    "",
    content,
    `--${boundary}--`,
  ].join("\r\n");

  const url = existingFileId
    ? `${DRIVE_UPLOAD_URL}/${existingFileId}?uploadType=multipart&fields=id,modifiedTime`
    : `${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id,modifiedTime`;

  const res = await fetch(url, {
    method:  existingFileId ? "PATCH" : "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new DriveError("Falha ao enviar dados para o Drive", res.status, errBody);
  }

  return res.json();
}

// ─── Download ─────────────────────────────────────────────────────────────────

async function downloadFile(accessToken: string, fileId: string): Promise<string> {
  const res = await fetch(`${DRIVE_FILES_URL}/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new DriveError("Falha ao baixar dados do Drive", res.status, errBody);
  }

  return res.text();
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Save the finance state to Google Drive.
 * Returns metadata about the saved file.
 */
export async function saveToGoogleDrive(state: unknown): Promise<SyncMetadata> {
  const accessToken = await getValidAccessToken();
  if (!accessToken) throw new Error("Não conectado ao Google. Faça login primeiro.");

  const content  = JSON.stringify({ state, savedAt: new Date().toISOString() });
  const existing = await findDataFile(accessToken);
  const file     = await uploadFile(accessToken, content, existing?.id ?? null);

  return {
    fileId:      file.id,
    modifiedTime: file.modifiedTime,
    syncedAt:    Date.now(),
  };
}

/**
 * Load the finance state from Google Drive.
 * Returns null if no file exists yet.
 */
export async function loadFromGoogleDrive(): Promise<{ state: unknown; savedAt: string } | null> {
  const accessToken = await getValidAccessToken();
  if (!accessToken) throw new Error("Não conectado ao Google. Faça login primeiro.");

  const file = await findDataFile(accessToken);
  if (!file) return null;

  const raw  = await downloadFile(accessToken, file.id);
  const data = JSON.parse(raw);
  return { state: data.state, savedAt: data.savedAt };
}

/**
 * Check if a backup file exists and when it was last modified.
 */
export async function getCloudBackupInfo(): Promise<{
  exists: boolean;
  modifiedTime: string | null;
} | null> {
  try {
    const accessToken = await getValidAccessToken();
    if (!accessToken) return null;
    const file = await findDataFile(accessToken);
    return { exists: !!file, modifiedTime: file?.modifiedTime ?? null };
  } catch {
    return null;
  }
}

// ─── Error class ─────────────────────────────────────────────────────────────

export class DriveError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly body: string
  ) {
    super(message);
    this.name = "DriveError";
  }

  get isUnauthorized() { return this.statusCode === 401; }
  get isForbidden()    { return this.statusCode === 403; }
  get isQuotaExceeded() {
    return this.statusCode === 403 && this.body.includes("storageQuotaExceeded");
  }
}

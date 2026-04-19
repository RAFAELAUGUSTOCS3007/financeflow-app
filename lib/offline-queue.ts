/**
 * lib/offline-queue.ts
 * Queue de operações offline com sync automático ao reconectar
 *
 * Problema: se o Google Drive sync falha por falta de conexão,
 * as operações do usuário ficam perdidas ou não sincronizadas.
 *
 * Solução:
 * 1. Toda operação de sync vai para a queue antes de tentar
 * 2. Se falhar por rede, fica na queue persistida
 * 3. Ao reconectar, a queue é processada em ordem
 * 4. Conflitos resolvidos por timestamp (last-write-wins)
 */

import { SecureStorage } from "./secure-storage";

export type QueueOperation = "SYNC_TO_CLOUD" | "SYNC_FROM_CLOUD";
export type QueueStatus = "pending" | "processing" | "failed" | "done";

export interface QueueEntry {
  id: string;
  operation: QueueOperation;
  payload: Record<string, unknown>;
  timestamp: string;    // ISO — used for conflict resolution
  attempts: number;
  status: QueueStatus;
  lastError?: string;
}

const QUEUE_KEY = "@financeflow_offline_queue_v1";
const MAX_ATTEMPTS = 5;

// ─── Queue CRUD ───────────────────────────────────────────────────────────────

async function loadQueue(): Promise<QueueEntry[]> {
  try {
    const raw = await SecureStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as QueueEntry[];
  } catch {
    return [];
  }
}

async function saveQueue(queue: QueueEntry[]): Promise<void> {
  await SecureStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * enqueue
 * Adds a new operation to the queue.
 */
export async function enqueue(
  operation: QueueOperation,
  payload: Record<string, unknown> = {}
): Promise<string> {
  const queue = await loadQueue();
  const entry: QueueEntry = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    operation,
    payload,
    timestamp: new Date().toISOString(),
    attempts: 0,
    status: "pending",
  };
  queue.push(entry);
  await saveQueue(queue);
  return entry.id;
}

/**
 * getPendingCount
 * Returns number of operations waiting to be processed.
 */
export async function getPendingCount(): Promise<number> {
  const queue = await loadQueue();
  return queue.filter((e) => e.status === "pending").length;
}

/**
 * processQueue
 * Attempts to process all pending operations.
 * Returns { processed, failed } counts.
 *
 * @param handler Function that actually performs the operation (e.g. syncToCloud)
 */
export async function processQueue(
  handler: (entry: QueueEntry) => Promise<void>
): Promise<{ processed: number; failed: number }> {
  const queue = await loadQueue();
  const pending = queue.filter((e) => e.status === "pending");

  let processed = 0;
  let failed = 0;

  for (const entry of pending) {
    // Mark as processing
    entry.status = "processing";
    entry.attempts++;
    await saveQueue(queue);

    try {
      await handler(entry);
      entry.status = "done";
      processed++;
    } catch (err: any) {
      entry.lastError = err?.message ?? "Unknown error";
      if (entry.attempts >= MAX_ATTEMPTS) {
        entry.status = "failed";
        failed++;
      } else {
        // Reset to pending for retry
        entry.status = "pending";
      }
    }

    await saveQueue(queue);
  }

  // Clean up done entries older than 24h
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  const cleaned = queue.filter(
    (e) => e.status !== "done" || new Date(e.timestamp).getTime() > cutoff
  );
  await saveQueue(cleaned);

  return { processed, failed };
}

/**
 * clearQueue
 * Removes all entries (use on logout/reset).
 */
export async function clearQueue(): Promise<void> {
  await SecureStorage.removeItem(QUEUE_KEY);
}

/**
 * getQueueStats
 * Returns stats for the UI indicator.
 */
export async function getQueueStats(): Promise<{
  pending: number;
  failed: number;
  total: number;
}> {
  const queue = await loadQueue();
  return {
    pending: queue.filter((e) => e.status === "pending").length,
    failed: queue.filter((e) => e.status === "failed").length,
    total: queue.length,
  };
}

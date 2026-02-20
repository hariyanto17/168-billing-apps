// backend/src/services/offlineQueue.ts
import * as fs from "fs";
import * as path from "path";
import { logger } from "./logger";

const QUEUE_FILE = path.join(__dirname, "../../data/offline-queue.json");

interface QueuedItem {
  id: string;
  type: "transaction" | "table" | "promo" | "user";
  operation: "create" | "update" | "delete";
  data: any;
  timestamp: number;
  retries: number;
}

/**
 * Load queue from file
 */
export const loadQueue = (): QueuedItem[] => {
  try {
    if (fs.existsSync(QUEUE_FILE)) {
      const data = fs.readFileSync(QUEUE_FILE, "utf-8");
      return JSON.parse(data) || [];
    }
  } catch (error) {
    logger.error("[Offline Queue] Error loading queue:", error);
  }
  return [];
};

/**
 * Save queue to file
 */
export const saveQueue = (queue: QueuedItem[]) => {
  try {
    const dir = path.dirname(QUEUE_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(QUEUE_FILE, JSON.stringify(queue, null, 2));
  } catch (error) {
    logger.error("[Offline Queue] Error saving queue:", error);
  }
};

/**
 * Add item to queue
 */
export const addToQueue = (
  type: "transaction" | "table" | "promo" | "user",
  operation: "create" | "update" | "delete",
  data: any,
): QueuedItem => {
  const queue = loadQueue();
  const item: QueuedItem = {
    id: `${type}-${operation}-${Date.now()}`,
    type,
    operation,
    data,
    timestamp: Date.now(),
    retries: 0,
  };
  queue.push(item);
  saveQueue(queue);
  logger.info(`[Offline Queue] Added ${type} ${operation} to queue`);
  return item;
};

/**
 * Remove item from queue
 */
export const removeFromQueue = (itemId: string) => {
  const queue = loadQueue();
  const filtered = queue.filter((item) => item.id !== itemId);
  saveQueue(filtered);
  logger.info(`[Offline Queue] Removed ${itemId} from queue`);
};

/**
 * Update retry count
 */
export const incrementRetry = (itemId: string) => {
  const queue = loadQueue();
  const item = queue.find((i) => i.id === itemId);
  if (item) {
    item.retries++;
    saveQueue(queue);
  }
};

/**
 * Get all queued items
 */
export const getQueue = (): QueuedItem[] => {
  return loadQueue();
};

/**
 * Get items by type
 */
export const getQueueByType = (type: string): QueuedItem[] => {
  const queue = loadQueue();
  return queue.filter((item) => item.type === type);
};

/**
 * Clear queue (call after successful sync)
 */
export const clearQueue = () => {
  saveQueue([]);
  logger.info("[Offline Queue] Queue cleared");
};

/**
 * Get queue size
 */
export const getQueueSize = (): number => {
  return loadQueue().length;
};

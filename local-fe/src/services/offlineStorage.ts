// frontend/src/services/offlineStorage.ts
/**
 * Offline Storage Service
 * Stores data in localStorage when network is down
 * Syncs with server when network is back
 */

const STORAGE_KEYS = {
  TABLES: 'offline_tables',
  PROMOS: 'offline_promos',
  TRANSACTIONS: 'offline_transactions',
  RESERVATIONS: 'offline_reservations',
  LAST_SYNC: 'offline_last_sync',
}

interface StoredItem {
  id: string
  data: any
  timestamp: number
  synced: boolean
}

class OfflineStorage {
  /**
   * Save tables to offline storage
   */
  saveTables(tables: any[]) {
    try {
      localStorage.setItem(
        STORAGE_KEYS.TABLES,
        JSON.stringify({
          data: tables,
          timestamp: Date.now(),
        })
      )
    } catch (error) {
      console.error('[OfflineStorage] Error saving tables:', error)
    }
  }

  /**
   * Get tables from offline storage
   */
  getTables(): any[] | null {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.TABLES)
      if (data) {
        return JSON.parse(data).data
      }
    } catch (error) {
      console.error('[OfflineStorage] Error loading tables:', error)
    }
    return null
  }

  /**
   * Save promos to offline storage
   */
  savePromos(promos: any[]) {
    try {
      localStorage.setItem(
        STORAGE_KEYS.PROMOS,
        JSON.stringify({
          data: promos,
          timestamp: Date.now(),
        })
      )
    } catch (error) {
      console.error('[OfflineStorage] Error saving promos:', error)
    }
  }

  /**
   * Get promos from offline storage
   */
  getPromos(): any[] | null {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.PROMOS)
      if (data) {
        return JSON.parse(data).data
      }
    } catch (error) {
      console.error('[OfflineStorage] Error loading promos:', error)
    }
    return null
  }

  /**
   * Queue transaction to sync later
   */
  queueTransaction(transaction: any): StoredItem {
    const item: StoredItem = {
      id: `tx-${Date.now()}`,
      data: transaction,
      timestamp: Date.now(),
      synced: false,
    }

    try {
      const existing = this.getPendingTransactions()
      existing.push(item)
      localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(existing))
    } catch (error) {
      console.error('[OfflineStorage] Error queuing transaction:', error)
    }

    return item
  }

  /**
   * Get pending transactions
   */
  getPendingTransactions(): StoredItem[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.TRANSACTIONS)
      if (data) {
        return JSON.parse(data)
      }
    } catch (error) {
      console.error('[OfflineStorage] Error loading transactions:', error)
    }
    return []
  }

  /**
   * Mark transaction as synced
   */
  markTransactionSynced(id: string) {
    try {
      const transactions = this.getPendingTransactions()
      const updated = transactions.map((tx) =>
        tx.id === id ? { ...tx, synced: true } : tx
      )
      localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(updated))
    } catch (error) {
      console.error('[OfflineStorage] Error marking transaction synced:', error)
    }
  }

  /**
   * Remove synced transactions
   */
  clearSyncedTransactions() {
    try {
      const transactions = this.getPendingTransactions()
      const pending = transactions.filter((tx) => !tx.synced)
      if (pending.length === 0) {
        localStorage.removeItem(STORAGE_KEYS.TRANSACTIONS)
      } else {
        localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(pending))
      }
    } catch (error) {
      console.error(
        '[OfflineStorage] Error clearing synced transactions:',
        error
      )
    }
  }

  /**
   * Queue reservation to sync later
   */
  queueReservation(reservation: any): StoredItem {
    const item: StoredItem = {
      id: `res-${Date.now()}`,
      data: reservation,
      timestamp: Date.now(),
      synced: false,
    }

    try {
      const existing = this.getPendingReservations()
      existing.push(item)
      localStorage.setItem(STORAGE_KEYS.RESERVATIONS, JSON.stringify(existing))
    } catch (error) {
      console.error('[OfflineStorage] Error queuing reservation:', error)
    }

    return item
  }

  /**
   * Get pending reservations
   */
  getPendingReservations(): StoredItem[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.RESERVATIONS)
      if (data) {
        return JSON.parse(data)
      }
    } catch (error) {
      console.error('[OfflineStorage] Error loading reservations:', error)
    }
    return []
  }

  /**
   * Set last sync timestamp
   */
  setLastSync(timestamp: number = Date.now()) {
    try {
      localStorage.setItem(STORAGE_KEYS.LAST_SYNC, timestamp.toString())
    } catch (error) {
      console.error('[OfflineStorage] Error setting last sync:', error)
    }
  }

  /**
   * Get last sync timestamp
   */
  getLastSync(): number | null {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.LAST_SYNC)
      return data ? parseInt(data, 10) : null
    } catch (error) {
      console.error('[OfflineStorage] Error getting last sync:', error)
    }
    return null
  }

  /**
   * Clear all offline data
   */
  clear() {
    try {
      Object.values(STORAGE_KEYS).forEach((key) => {
        localStorage.removeItem(key)
      })
    } catch (error) {
      console.error('[OfflineStorage] Error clearing storage:', error)
    }
  }
}

export const offlineStorage = new OfflineStorage()
export default offlineStorage

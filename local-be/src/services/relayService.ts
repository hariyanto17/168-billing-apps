/**
 * Relay Service Module
 * Main entry point for relay operations
 * 
 * This file re-exports functions from specialized modules for backward compatibility.
 * For better organization, see:
 * - relayStatePersistence.ts: State save/load operations
 * - relayHardware.ts: Hardware control
 * - relayTimeout.ts: Timeout handling
 */

// Re-export from specialized modules
export { saveStateToFile, loadStateFromFile } from "./relayStatePersistence";
export { sendRelay } from "./relayHardware";
export { handleRelayTimeout } from "./relayTimeout";

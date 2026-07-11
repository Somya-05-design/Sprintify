import { EventEmitter } from 'events';

// Create a singleton EventEmitter to handle in-memory change notifications.
// This is used for Server-Sent Events (SSE) streaming updates in single-instance deployments.
class ChangeBus extends EventEmitter {
  notify() {
    this.emit('change');
  }
}

// Global variable to persist the event emitter instance across hot reloads in development.
const globalForChangeBus = global as unknown as { changeBus?: ChangeBus };

export const changeBus = globalForChangeBus.changeBus || new ChangeBus();

if (process.env.NODE_ENV !== 'production') {
  globalForChangeBus.changeBus = changeBus;
}

export function notifyChange() {
  changeBus.notify();
}

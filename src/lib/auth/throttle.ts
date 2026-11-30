/**
 * Rallentamento progressivo dei tentativi di login sbagliati, per indirizzo IP.
 * È "best effort": su Cloudflare ogni istanza del Worker ha la sua memoria. La vera difesa resta
 * una password lunga; questo rende comunque lenti i tentativi a raffica.
 */

const BASE_DELAY_MS = 500;
const MAX_DELAY_MS = 10_000;
const FORGET_AFTER_MS = 15 * 60 * 1000;
const MAX_ENTRIES = 500;

interface Entry {
  fails: number;
  lastFail: number;
}

export class LoginThrottle {
  private entries = new Map<string, Entry>();

  /** Attesa da applicare prima di valutare il prossimo tentativo di questa chiave. */
  delayFor(key: string, now: number = Date.now()): number {
    const e = this.entries.get(key);
    if (!e) return 0;
    if (now - e.lastFail > FORGET_AFTER_MS) {
      this.entries.delete(key);
      return 0;
    }
    return Math.min(BASE_DELAY_MS * 2 ** (e.fails - 1), MAX_DELAY_MS);
  }

  recordFailure(key: string, now: number = Date.now()) {
    const e = this.entries.get(key);
    const fails = e && now - e.lastFail <= FORGET_AFTER_MS ? e.fails + 1 : 1;
    this.entries.delete(key);
    this.entries.set(key, { fails, lastFail: now });
    if (this.entries.size > MAX_ENTRIES) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
  }

  recordSuccess(key: string) {
    this.entries.delete(key);
  }
}

export const loginThrottle = new LoginThrottle();

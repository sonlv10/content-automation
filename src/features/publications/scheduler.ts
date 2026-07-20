import type { CoordinatorResult, PublicationCoordinator } from "./coordinator";

export type SchedulerClock = {
  now: () => Date;
  setTimeout: (handler: () => void, delayMs: number) => ReturnType<typeof globalThis.setTimeout>;
  clearTimeout: (handle: ReturnType<typeof globalThis.setTimeout>) => void;
};

export type SchedulerState = { lastCheckAt: Date | null; nextCheckAt: Date | null; running: boolean; lastResult: CoordinatorResult | null };

const nextHour = (date: Date) => {
  const next = new Date(date);
  next.setMinutes(0, 0, 0);
  next.setHours(next.getHours() + 1);
  return next;
};

export class HourlyScheduler {
  private timer: ReturnType<typeof globalThis.setTimeout> | null = null;
  private started = false;
  private lastSlot: string | null = null;
  private state: SchedulerState = { lastCheckAt: null, nextCheckAt: null, running: false, lastResult: null };

  constructor(private readonly coordinator: Pick<PublicationCoordinator, "runCheck">, private readonly clock: SchedulerClock = {
    now: () => new Date(),
    setTimeout: (handler, delay) => globalThis.setTimeout(handler, delay),
    clearTimeout: (handle) => globalThis.clearTimeout(handle),
  }) {}

  getState(): SchedulerState { return { ...this.state }; }

  async runStartupCheck(): Promise<CoordinatorResult> {
    return this.runCheck(this.clock.now());
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.scheduleNext();
  }

  stop(): void {
    this.started = false;
    if (this.timer !== null) this.clock.clearTimeout(this.timer);
    this.timer = null;
    this.state = { ...this.state, nextCheckAt: null };
  }

  private scheduleNext(): void {
    if (!this.started) return;
    const next = nextHour(this.clock.now());
    this.state = { ...this.state, nextCheckAt: next };
    this.timer = this.clock.setTimeout(() => {
      void this.runCheck(new Date(next)).finally(() => this.scheduleNext());
    }, Math.max(0, next.getTime() - this.clock.now().getTime()));
  }

  private async runCheck(at: Date): Promise<CoordinatorResult> {
    const slot = `${at.getFullYear()}-${at.getMonth()}-${at.getDate()}-${at.getHours()}`;
    if (slot === this.lastSlot) return this.state.lastResult ?? { itemId: null, status: "idle", attempts: 0 };
    this.lastSlot = slot;
    this.state = { ...this.state, running: true, lastCheckAt: at };
    try {
      const result = await this.coordinator.runCheck();
      this.state = { ...this.state, running: false, lastResult: result };
      return result;
    } catch (error) {
      this.state = { ...this.state, running: false };
      throw error;
    }
  }
}

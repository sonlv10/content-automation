import { describe, expect, it, vi } from "vitest";
import { HourlyScheduler, type SchedulerClock } from "./scheduler";

function clock(at: string): SchedulerClock {
  const now = new Date(at);
  return { now: () => now, setTimeout: vi.fn(() => 1 as ReturnType<typeof setTimeout>), clearTimeout: vi.fn() };
}

describe("HourlyScheduler", () => {
  it("runs startup once and prevents duplicate checks for the same slot", async () => {
    const runCheck = vi.fn().mockResolvedValue({ itemId: "a", status: "prepared", attempts: 1 });
    const scheduler = new HourlyScheduler({ runCheck }, clock("2026-07-20T23:27:00+07:00"));
    await scheduler.runStartupCheck();
    await scheduler.runStartupCheck();
    expect(runCheck).toHaveBeenCalledOnce();
    expect(scheduler.getState().lastResult?.itemId).toBe("a");
  });

  it("schedules the next fixed hourly boundary and clears it on stop", () => {
    const runtime = clock("2026-07-20T23:27:00+07:00");
    const scheduler = new HourlyScheduler({ runCheck: vi.fn() }, runtime);
    scheduler.start();
    expect(runtime.setTimeout).toHaveBeenCalledOnce();
    expect(scheduler.getState().nextCheckAt?.getMinutes()).toBe(0);
    scheduler.stop();
    expect(runtime.clearTimeout).toHaveBeenCalledOnce();
    expect(scheduler.getState().nextCheckAt).toBeNull();
  });
});

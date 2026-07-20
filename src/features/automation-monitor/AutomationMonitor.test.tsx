// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AutomationMonitor } from "./AutomationMonitor";

describe("AutomationMonitor", () => {
  it("shows run controls for failed and active runs", () => {
    const onRetry = vi.fn(), onCancel = vi.fn();
    render(<AutomationMonitor runs={[{ id: "1", status: "failed", step: "Publish", attempts: 3, error: "Timed out" }, { id: "2", status: "running", step: "Prepare", attempts: 1 }]} actions={{ onRetry, onCancel, onManualAction: vi.fn() }} />);
    expect(screen.getByRole("alert").textContent).toContain("Timed out");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onRetry).toHaveBeenCalledWith(expect.objectContaining({ id: "1" }));
    expect(onCancel).toHaveBeenCalledWith(expect.objectContaining({ id: "2" }));
  });
});

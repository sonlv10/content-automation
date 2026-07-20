// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ContentEditor } from "./ContentEditor";

describe("ContentEditor", () => {
  it("keeps original read-only and saves edits", () => {
    const onSave = vi.fn();
    render(<ContentEditor content={{ id: 1, originalContent: "Original", currentContent: "Draft", status: "draft" }} actions={{ onSave, onApprove: vi.fn(), onReject: vi.fn(), onDelete: vi.fn() }} />);
    expect(screen.getByLabelText("Original content").hasAttribute("readonly")).toBe(true);
    fireEvent.change(screen.getByLabelText("Current content"), { target: { value: "Edited" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ currentContent: "Edited" }));
  });
});

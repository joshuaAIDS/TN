import { describe, it, expect, beforeEach } from "vitest";
import { render, fireEvent, cleanup } from "@testing-library/react";
import { Modal } from "./Modal.jsx";
import { useStore } from "../store/useStore.js";

describe("<Modal>", () => {
  beforeEach(() => {
    cleanup();
    useStore.setState({ dialog: { kind: "ec", props: {}, n: 1 }, chain: { steps: ["ec", "waqf"], i: 0 } });
  });

  it("Esc closes the dialog as a user close, which stops the land-report run", () => {
    render(<Modal title="T">body</Modal>);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(useStore.getState().dialog).toBeNull();
    expect(useStore.getState().chain).toBeNull();
  });

  it("has a real close button and a labelled dialog", () => {
    const { getByRole } = render(<Modal title="Waqf land check">body</Modal>);
    expect(getByRole("dialog", { name: "Waqf land check" })).toBeTruthy();
    fireEvent.click(getByRole("button", { name: "Close" }));
    expect(useStore.getState().dialog).toBeNull();
  });

  it("moves focus in, keeps Tab inside and gives focus back on close", () => {
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();
    const { getByRole, getByLabelText, unmount } = render(
      <Modal title="T">
        <label>
          Name
          <input />
        </label>
      </Modal>,
    );
    expect(getByRole("dialog").contains(document.activeElement)).toBe(true);
    const close = getByRole("button", { name: "Close" });
    const input = getByLabelText("Name");
    input.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(input);
    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});

import { describe, expect, it } from "vitest";
import { parseCommand } from "./commands";

describe("parseCommand", () => {
  it("parses master commands case-insensitively", () => {
    expect(parseCommand("/scan now").command).toBe("/SCAN");
    expect(parseCommand("/BACKUP nightly").args).toBe("nightly");
  });

  it("returns null for unknown commands", () => {
    expect(parseCommand("hello").command).toBeNull();
  });
});

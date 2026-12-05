import { describe, expect, it } from "vitest";
import { packageInfo } from "./index";

describe("@sgpt/simulator", () => {
  it("is wired into the workspace", () => {
    expect(packageInfo.name).toBe("@sgpt/simulator");
  });
});

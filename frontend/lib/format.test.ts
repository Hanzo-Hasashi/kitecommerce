import { describe, expect, it } from "vitest";
import { money, specLine, stepIndex, titleCase } from "./format";

describe("format", () => {
  it("formats kwacha", () => { expect(money("5000")).toBe("K5,000.00"); expect(money(null)).toBe(""); });
  it("builds spec line", () => { expect(specLine({ storage_gb: 128, ram_gb: 6, colour: "Black", condition: "new" })).toBe("6GB RAM · 128GB · Black · new"); });
  it("finds order step", () => { expect(stepIndex("dispatched")).toBe(6); expect(stepIndex("cancelled")).toBe(-1); });
  it("title-cases", () => { expect(titleCase("ready_for_dispatch")).toBe("Ready For Dispatch"); });
});

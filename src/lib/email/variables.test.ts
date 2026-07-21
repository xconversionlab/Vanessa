import { describe, it, expect } from "vitest";
import { extractVariables, validateTemplateVariables, substituteVariables } from "./variables";

/** Final-review tests (Phase 9). Template variables feed real sent
 * emails — a silent substitution failure ships a broken email to a
 * real prospect, so the documented "visibly wrong beats silently
 * blank" behavior is load-bearing. */

describe("extractVariables", () => {
  it("extracts deduplicated variables in first-appearance order", () => {
    expect(extractVariables("Hi {{contact_name}}, {{company_name}} — {{contact_name}}")).toEqual([
      "contact_name",
      "company_name",
    ]);
  });

  it("returns empty for text with no variables", () => {
    expect(extractVariables("No variables here")).toEqual([]);
  });
});

describe("validateTemplateVariables", () => {
  it("accepts only supported variables", () => {
    expect(validateTemplateVariables("Hi {{contact_name}} from {{company_name}}").valid).toBe(true);
  });

  it("names each unknown variable so the user can fix the template", () => {
    const result = validateTemplateVariables("Hi {{contact_name}}, {{made_up}} and {{also_fake}}");
    expect(result.valid).toBe(false);
    expect(result.unknownVariables).toEqual(["made_up", "also_fake"]);
  });
});

describe("substituteVariables", () => {
  it("substitutes resolved values", () => {
    expect(substituteVariables("Hi {{contact_name}}!", { contact_name: "Jordan" })).toBe("Hi Jordan!");
  });

  it("leaves missing values as the literal token — visibly wrong beats silently blank in a sent email", () => {
    expect(substituteVariables("Hi {{contact_name}}!", {})).toBe("Hi {{contact_name}}!");
    expect(substituteVariables("Hi {{contact_name}}!", { contact_name: "" })).toBe("Hi {{contact_name}}!");
  });

  it("substitutes every occurrence, not just the first", () => {
    expect(substituteVariables("{{owner_name}} + {{owner_name}}", { owner_name: "Sam" })).toBe("Sam + Sam");
  });
});

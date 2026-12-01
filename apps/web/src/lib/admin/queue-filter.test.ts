import { describe, expect, it } from "vitest";

import { applicationSearch, orSafe, phoneDigits } from "./queue-filter";

/**
 * `.or()` takes a PostgREST filter EXPRESSION, not a value, and that grammar is
 * comma-delimited. Six admin queries interpolated an operator's search term
 * straight into one, so an ordinary term like "lagos, ikeja" ended the
 * condition halfway through and a term containing `)` closed the group.
 *
 * These are character-level tests on purpose. The thing that broke was one
 * character, and a test that only checked "does it still find lagos" would have
 * passed on the broken version.
 */
describe("orSafe", () => {
  it("wraps the value so a comma cannot end the condition", () => {
    expect(orSafe("%lagos, ikeja%")).toBe('"%lagos, ikeja%"');
  });

  it("escapes a double quote so the quoting cannot be closed early", () => {
    expect(orSafe('a "quoted" place')).toBe('"a \\"quoted\\" place"');
  });

  it("escapes a backslash BEFORE the quotes, or the escape escapes itself", () => {
    expect(orSafe("back\\slash")).toBe('"back\\\\slash"');
    /* The ordering is the whole trick. Replacing quotes first would turn `\"`
       into `\\"`, whose backslash then pairs with the one the second pass adds
       and leaves the quote live. */
    expect(orSafe('\\"')).toBe('"\\\\\\""');
  });

  it("contains the grouping characters of the grammar itself", () => {
    const hostile = "x)or(id.gt.0";
    const out = orSafe(hostile);
    expect(out.startsWith('"')).toBe(true);
    expect(out.endsWith('"')).toBe(true);
    /* Every quote inside the wrapper is escaped, so the first unescaped quote
       is the closing one. That is what makes the parentheses inert. */
    expect(out.slice(1, -1).replace(/\\./g, "")).not.toContain('"');
  });

  it("leaves an ordinary term alone apart from the wrapper", () => {
    expect(orSafe("%lagos%")).toBe('"%lagos%"');
  });
});

/* 1 December 2026: the queue passed "VL-AGT-14229" and the desk searched only names. */
describe("applicationSearch", () => {
  it("searches the reference, the email and the phone, not only the names", () => {
    const or = applicationSearch("VL-AGT-14229");
    for (const column of ["full_name", "business_name", "reference", "email", "phone"]) {
      expect(or).toContain(`${column}.ilike."%VL-AGT-14229%"`);
    }
  });

  it("meets a phone typed the local way against the stored +234 form", () => {
    expect(phoneDigits("0803 123 4567")).toBe("8031234567");
    expect(phoneDigits("+234 803 123 4567")).toBe("8031234567");
    expect(phoneDigits("VL-AGT-14229")).toBe(null);
    expect(applicationSearch("0803 123 4567")).toContain('phone.ilike."%8031234567%"');
  });
});

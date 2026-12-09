import { describe, expect, it } from "vitest";
import { missingDocumentsMessage, documentChecklist } from "../admin/application-documents";
import { kindsNamedIn, responseSlots } from "./application-respond-model";

/*
 * THE REPLY OFFERS WHAT THE REVIEW ASKED FOR, FIRST (1 December 2026).
 */

describe("which slots the reply offers", () => {
  it("offers everybody the ID, the selfie and the proof of address", () => {
    expect(responseSlots({ supplyRole: "agent", type: "individual", asked: [] }).map((s) => s.kind)).toEqual([
      "identity",
      "selfie",
      "address",
    ]);
  });

  it("adds the papers each form is about", () => {
    expect(responseSlots({ supplyRole: "owner", type: "individual", asked: [] }).map((s) => s.kind)).toContain("ownership");
    const firm = responseSlots({ supplyRole: "firm", type: "individual", asked: [] }).map((s) => s.kind);
    expect(firm).toContain("business");
    expect(firm).toContain("association");
    expect(responseSlots({ supplyRole: null, type: "business", asked: [] }).map((s) => s.kind)).toContain("business");
  });

  it("puts what was asked for first, once, and offers it even when the form would not", () => {
    const slots = responseSlots({ supplyRole: "agent", type: "individual", asked: ["selfie", "ownership", "selfie", "mandate"] });
    expect(slots).toEqual([
      { kind: "selfie", asked: true },
      { kind: "ownership", asked: true },
      { kind: "identity", asked: false },
      { kind: "address", asked: false },
    ]);
  });
});

describe("what the reviewer's note names", () => {
  it("reads the note the review screen writes for a missing ID, selfie and proof of address", () => {
    const rows = documentChecklist({ supplyRole: "agent", type: "individual", ownershipDocument: null, associationProof: null, documents: [] });
    expect(kindsNamedIn(missingDocumentsMessage(rows))).toEqual(["identity", "selfie", "address"]);
  });

  it("reads a reviewer's own words", () => {
    expect(kindsNamedIn("Your selfie is too dark, please take another.")).toEqual(["selfie"]);
    expect(kindsNamedIn("Please send the CAC certificate and a proof of address.")).toEqual(["address", "business"]);
    expect(kindsNamedIn("We need the signed letter from your principal.")).toEqual(["association"]);
    expect(kindsNamedIn("Thank you, we did look at it.")).toEqual([]);
    expect(kindsNamedIn(null)).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { documentChecklist, missingDocumentsMessage, missingSummary } from "./application-documents";

const agent = (kinds: string[]) => ({
  supplyRole: "agent",
  type: "individual",
  ownershipDocument: null,
  associationProof: null,
  documents: kinds.map((kind, i) => ({ id: `00000000-0000-4000-8000-00000000000${i}`, kind, media: "image" as const })),
});

describe("what an application should have sent (1 December 2026)", () => {
  it("lists the ID photo and the selfie for an agent, and marks the one not sent", () => {
    /* VL-AGT-14229: a selfie, no ID photo. */
    const rows = documentChecklist(agent(["selfie"]));
    expect(rows.map((r) => [r.label, r.sent.length])).toEqual([
      ["ID photo", 0],
      ["Selfie", 1],
    ]);
    expect(missingSummary(rows)).toBe("1 document missing: ID photo");
    const message = missingDocumentsMessage(rows);
    expect(message).toContain("photo of your ID");
    expect(message).not.toContain("selfie");
    expect(message).not.toMatch(/[\u2013\u2014]/);
  });

  it("says nothing is missing when both were sent", () => {
    const rows = documentChecklist(agent(["identity", "selfie"]));
    expect(missingSummary(rows)).toBe(null);
    expect(missingDocumentsMessage(rows)).toBe("");
  });

  it("counts two missing in one line", () => {
    expect(missingSummary(documentChecklist(agent([])))).toBe("2 documents missing: ID photo, Selfie");
  });

  it("asks an owner for the paper only when they said they hold one", () => {
    const owner = { supplyRole: "owner", type: "individual", associationProof: null, documents: [] };
    expect(missingSummary(documentChecklist({ ...owner, ownershipDocument: "none" }))).toBe(null);
    expect(missingSummary(documentChecklist({ ...owner, ownershipDocument: "c_of_o" }))).toBe("1 document missing: Proof of ownership");
  });

  it("asks a firm for the letter only on the letter route", () => {
    const firm = { supplyRole: "firm", type: "business", ownershipDocument: null, documents: [] };
    expect(missingSummary(documentChecklist({ ...firm, associationProof: "principal" }))).toBe(null);
    expect(missingSummary(documentChecklist({ ...firm, associationProof: "letter" }))).toBe("1 document missing: Letter from their principal");
  });

  it("still shows a document sent that the form does not ask for, after the expected ones", () => {
    const rows = documentChecklist(agent(["identity", "selfie", "address"]));
    expect(rows.map((r) => [r.kind, r.expected])).toEqual([
      ["identity", true],
      ["selfie", true],
      ["address", false],
    ]);
  });
});

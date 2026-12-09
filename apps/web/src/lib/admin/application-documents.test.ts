import { describe, expect, it } from "vitest";
import { documentChecklist, expectedKinds, missingDocumentsMessage, missingSummary } from "./application-documents";

const agent = (kinds: string[]) => ({
  supplyRole: "agent",
  type: "individual",
  ownershipDocument: null,
  associationProof: null,
  documents: kinds.map((kind, i) => ({ id: `00000000-0000-4000-8000-00000000000${i}`, kind, media: "image" as const })),
});

describe("what an application should have sent (1 December 2026)", () => {
  it("lists the ID photo, the selfie and the proof of address for an agent, and marks the ones not sent", () => {
    /* VL-AGT-14229: a selfie, no ID photo, and (filed before 9 December
       2026) no proof of address. */
    const rows = documentChecklist(agent(["selfie"]));
    expect(rows.map((r) => [r.label, r.sent.length])).toEqual([
      ["ID photo", 0],
      ["Selfie", 1],
      ["Proof of address", 0],
    ]);
    expect(missingSummary(rows)).toBe("2 documents missing: ID photo, Proof of address");
    const message = missingDocumentsMessage(rows);
    expect(message).toContain("photo of your ID");
    expect(message).toContain("proof of address");
    expect(message).toMatch(/utility bill, bank statement or tenancy agreement/);
    expect(message).not.toContain("selfie");
    expect(message).not.toMatch(/[\u2013\u2014]/);
  });

  it("says nothing is missing when all three were sent", () => {
    const rows = documentChecklist(agent(["identity", "selfie", "address"]));
    expect(missingSummary(rows)).toBe(null);
    expect(missingDocumentsMessage(rows)).toBe("");
  });

  it("counts every missing document in one line", () => {
    expect(missingSummary(documentChecklist(agent([])))).toBe("3 documents missing: ID photo, Selfie, Proof of address");
  });

  it("asks an owner for the proof of address always, and the paper only when they said they hold one", () => {
    const owner = { supplyRole: "owner", type: "individual", associationProof: null, documents: [] };
    expect(missingSummary(documentChecklist({ ...owner, ownershipDocument: "none" }))).toBe("1 document missing: Proof of address");
    expect(missingSummary(documentChecklist({ ...owner, ownershipDocument: "c_of_o" }))).toBe(
      "2 documents missing: Proof of address, Proof of ownership",
    );
    const sent = [{ id: "00000000-0000-4000-8000-000000000001", kind: "address", media: "pdf" as const }];
    expect(missingSummary(documentChecklist({ ...owner, ownershipDocument: "none", documents: sent }))).toBe(null);
  });

  it("asks a firm for the proof of its office address always, and the letter only on the letter route", () => {
    const firm = { supplyRole: "firm", type: "business", ownershipDocument: null, documents: [] };
    expect(missingSummary(documentChecklist({ ...firm, associationProof: "principal" }))).toBe("1 document missing: Proof of address");
    expect(missingSummary(documentChecklist({ ...firm, associationProof: "letter" }))).toBe(
      "2 documents missing: Proof of address, Letter from their principal",
    );
  });

  it("leaves the older six step form as it was", () => {
    const older = { supplyRole: null, ownershipDocument: null, associationProof: null };
    expect(expectedKinds({ ...older, type: "individual" })).toEqual(["identity", "selfie"]);
    expect(expectedKinds({ ...older, type: "business" })).toEqual(["identity", "selfie", "business"]);
  });

  it("still shows a document sent that the form does not ask for, after the expected ones", () => {
    const rows = documentChecklist(agent(["identity", "selfie", "address", "business"]));
    expect(rows.map((r) => [r.kind, r.expected])).toEqual([
      ["identity", true],
      ["selfie", true],
      ["address", true],
      ["business", false],
    ]);
  });
});

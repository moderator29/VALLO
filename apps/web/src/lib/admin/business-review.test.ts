import { describe, expect, it } from "vitest";
import { missingDocuments } from "./application-documents";
import {
  BUSINESS_NOTE_MAX,
  businessDocumentChecklist,
  businessExpectedKinds,
  businessMissingItems,
  businessMissingMessage,
  businessMissingSummary,
  restaurantChecks,
  type BusinessReviewInput,
} from "./business-review";

/*
 * WHAT A HOST APPLICATION SHOULD HAVE SENT (1 December 2026). The rules the
 * business review screen draws its crosses from, pinned to what the host
 * wizard asks for.
 */

const DASHES = /[\u2013\u2014]/;

function host(over: Partial<BusinessReviewInput> = {}): BusinessReviewInput {
  return {
    kind: "hotel",
    hostType: "business",
    name: "Lagoon View Hotel",
    phone: "+2348012345678",
    address: "12 Admiralty Way",
    city: "Lagos",
    stateCode: "LA",
    registeredName: "Lagoon View Hospitality Ltd",
    cacNumber: "RC123456",
    representativeName: "Adaeze Okafor",
    representativePhone: "+2348098765432",
    consents: { accuracy: "2026-11-30T10:00:00Z", terms: "2026-11-30T10:00:00Z", processing: "2026-11-30T10:00:00Z" },
    hygieneAttestedAt: null,
    payoutName: "LAGOON VIEW HOSPITALITY LTD",
    photoCount: 0,
    documents: [
      { id: "d1", kind: "identity", media: "image" },
      { id: "d2", kind: "registration", media: "pdf" },
    ],
    properties: [{ photoCount: 4, hasPin: true, roomTypeCount: 2, ratePlanCount: 2 }],
    restaurant: null,
    ...over,
  };
}

describe("the documents a host application is asked for", () => {
  it("asks everybody for the representative's ID", () => {
    expect(businessExpectedKinds({ hostType: "individual", cacNumber: null })).toEqual([{ kind: "identity", optional: false }]);
    expect(businessExpectedKinds({ hostType: "restaurant", cacNumber: null })).toEqual([{ kind: "identity", optional: false }]);
  });

  it("asks a registered business for its CAC certificate, and offers the authority to act as optional", () => {
    expect(businessExpectedKinds({ hostType: "business", cacNumber: "RC1" })).toEqual([
      { kind: "identity", optional: false },
      { kind: "registration", optional: false },
      { kind: "association", optional: true },
    ]);
  });

  it("treats an older application with a CAC number as a registered business", () => {
    expect(businessExpectedKinds({ hostType: null, cacNumber: "RC1" }).map((entry) => entry.kind)).toContain("registration");
  });

  it("marks a missing CAC certificate as missing, and the optional authority as not sent but not missing", () => {
    const rows = businessDocumentChecklist(host({ documents: [{ id: "d1", kind: "identity", media: "image" }] }));
    expect(rows.map((row) => [row.kind, row.sent.length])).toEqual([
      ["identity", 1],
      ["registration", 0],
      ["association", 0],
    ]);
    expect(missingDocuments(rows).map((row) => row.kind)).toEqual(["registration"]);
    expect(rows.find((row) => row.kind === "association")?.optional).toBe(true);
  });

  it("still shows a paper that was sent but not asked for, after the rest", () => {
    const rows = businessDocumentChecklist(
      host({ hostType: "restaurant", kind: "restaurant", documents: [{ id: "h", kind: "hygiene", media: "image" }] }),
    );
    expect(rows.map((row) => [row.kind, row.expected])).toEqual([
      ["identity", true],
      ["hygiene", false],
    ]);
  });
});

describe("what else is missing", () => {
  it("finds nothing on a complete hotel", () => {
    const row = host();
    expect(businessMissingItems(row)).toEqual([]);
    expect(businessMissingSummary(businessDocumentChecklist(row), [])).toBeNull();
    expect(businessMissingMessage(businessDocumentChecklist(row), [])).toBe("");
  });

  it("names what a stay lacks: the pin, the photographs, the rooms, the bank and a consent", () => {
    const row = host({
      properties: [{ photoCount: 0, hasPin: false, roomTypeCount: 0, ratePlanCount: 0 }],
      payoutName: null,
      consents: { accuracy: "2026-11-30T10:00:00Z", terms: "2026-11-30T10:00:00Z" },
    });
    expect(businessMissingItems(row).map((item) => item.key)).toEqual([
      "property-photo",
      "pin",
      "room-type",
      "rate",
      "bank",
      "consent-processing",
    ]);
  });

  it("names what a restaurant lacks instead of rooms", () => {
    const row = host({
      kind: "restaurant",
      hostType: "restaurant",
      registeredName: null,
      cacNumber: null,
      properties: [],
      restaurant: { priceBand: null, windowCount: 0 },
    });
    expect(businessMissingItems(row).map((item) => item.key)).toEqual([
      "price-band",
      "service-window",
      "hygiene",
      "restaurant-photo",
    ]);
  });

  it("sums it all up in one line, documents first", () => {
    const row = host({ documents: [], payoutName: null });
    const summary = businessMissingSummary(businessDocumentChecklist(row), businessMissingItems(row));
    expect(summary).toBe("3 things missing: Government issued ID, CAC certificate, A bank account for payouts");
  });
});

describe("the note Ask for more information opens with", () => {
  it("names each missing thing in words the host can act on", () => {
    const row = host({ documents: [{ id: "d1", kind: "identity", media: "image" }] });
    const note = businessMissingMessage(businessDocumentChecklist(row), businessMissingItems(row));
    expect(note).toContain("- Your CAC certificate");
    expect(note).not.toContain("authorising");
    expect(note).not.toMatch(DASHES);
  });

  it("always fits the 400 characters the action accepts, and counts what it left out", () => {
    const row = host({
      documents: [],
      name: "",
      phone: null,
      address: null,
      city: null,
      stateCode: null,
      registeredName: null,
      cacNumber: null,
      representativeName: null,
      representativePhone: null,
      payoutName: null,
      consents: {},
      properties: [],
    });
    const items = businessMissingItems(row);
    expect(items.length).toBeGreaterThan(10);
    const note = businessMissingMessage(businessDocumentChecklist(row), items);
    expect(note.length).toBeLessThanOrEqual(BUSINESS_NOTE_MAX);
    expect(note.length).toBeGreaterThanOrEqual(12);
    expect(note).toMatch(/Plus \d+ things? more that your application lists\./);
    expect(note).not.toMatch(DASHES);
  });
});

describe("a restaurant's readiness", () => {
  it("blocks on the week, the place and the phone, and only flags the rest", () => {
    const checks = restaurantChecks({
      kind: "restaurant",
      city: "Lagos",
      area: "Ikoyi",
      stateCode: "LA",
      phone: null,
      photoCount: 0,
      restaurant: { priceBand: 2, cuisineCount: 1, windowCount: 0 },
    });
    expect(checks.blocking.filter((check) => !check.pass).map((check) => check.label)).toEqual([
      "A service with hours and a guest number",
      "A phone number somebody answers",
    ]);
    expect(checks.thin.filter((check) => !check.pass).map((check) => check.label)).toEqual(["Photographs of the venue"]);
  });
});

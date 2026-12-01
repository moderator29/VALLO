/**
 * THE HOST APPLICATION REVIEW SCREEN (1 December 2026).
 *
 * A registered hotel that sent its representative's ID and no CAC
 * certificate, with one room photographed and one not. Rendered for real:
 * the CAC row carries a cross and "Not sent", the ID carries its photo from
 * our own origin, the optional authority to act is not counted as missing,
 * the room without a photograph says so in words, the summary names what is
 * missing, "Ask for more information" comes first with the note written, and
 * the whole thing fits a 390px phone.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDictionary } from "@vallo/i18n";
import { BROWSER_TEST_TIMEOUT, closeBrowser, hasBrowser, mountInBrowser, warmBrowser } from "@/lib/testing/mount-in-browser";
import { layoutCss } from "@/lib/testing/locale-fit";
import type { BusinessQueueRow, BusinessReviewExtras } from "@/lib/admin/business-queries";
import {
  businessDocumentChecklist,
  businessMissingItems,
  businessMissingMessage,
  businessMissingSummary,
} from "@/lib/admin/business-review";
import { adminUi } from "../../_components/ui";
import { DocumentChecklist, MissingBanner } from "../../agents/[id]/ApplicationDocuments";
import { RestaurantOffer, StaysOffer } from "./BusinessOffer";

vi.setConfig({ testTimeout: BROWSER_TEST_TIMEOUT });
beforeAll(warmBrowser);
afterAll(closeBrowser);

const ID_DOC = "00000000-0000-4000-8000-000000000b01";
const PROPERTY = "00000000-0000-4000-8000-000000000b02";
const PHOTO = "https://uccixoonmbhrnyczyigt.supabase.co/storage/v1/object/public/accommodation-photos/a/cover.jpg";
const ROOM_PHOTO = "https://uccixoonmbhrnyczyigt.supabase.co/storage/v1/object/public/accommodation-photos/a/room.jpg";

const row: BusinessQueueRow = {
  id: "00000000-0000-4000-8000-000000000b00",
  name: "Lagoon View Hotel and Suites Victoria Island",
  slug: "lagoon-view",
  kind: "hotel",
  status: "SUBMITTED",
  hostType: "business",
  city: "Lagos",
  area: "Victoria Island",
  stateCode: "LA",
  address: "12 Admiralty Way",
  phone: "+2348012345678",
  email: "frontdesk@example.test",
  cacNumber: "RC 1234567",
  registeredName: "Lagoon View Hospitality Limited",
  tin: null,
  representativeName: "Adaeze Okafor",
  representativePhone: "+2348098765432",
  consents: { accuracy: "2026-11-30T10:00:00Z", terms: "2026-11-30T10:00:00Z", processing: "2026-11-30T10:00:00Z" },
  hygieneAttestedAt: null,
  licenceAttestedAt: null,
  ownerId: "00000000-0000-4000-8000-000000000b09",
  ownerName: "Adaeze Okafor",
  payoutName: "LAGOON VIEW HOSPITALITY LIMITED",
  payoutBank: "Guaranty Trust Bank",
  payoutNameMismatch: false,
  verificationTier: 0,
  verified: false,
  photoCount: 0,
  submittedAt: "2026-11-30T10:05:00Z",
  reviewedAt: null,
  reviewNotes: null,
  createdAt: "2026-11-30T09:00:00Z",
  documents: [{ id: ID_DOC, kind: "identity", uploadedAt: "2026-11-30T09:30:00Z", media: "image" }],
  rungs: [],
  properties: [
    {
      id: PROPERTY,
      name: "Lagoon View, Admiralty Way",
      status: "DRAFT",
      hasPin: true,
      photoCount: 1,
      photos: [PHOTO],
      roomTypeCount: 2,
      ratePlanCount: 2,
      roomPhotos: [{ roomTypeId: "r1", name: "Deluxe King", photos: [ROOM_PHOTO] }],
    },
  ],
  restaurant: null,
  resubmission: false,
  history: [],
  consentWithdrawals: [],
};

const extras: BusinessReviewExtras = {
  roomTypes: [
    { id: "r1", accommodationId: PROPERTY, name: "Deluxe King", ratePlanCount: 1, photos: [ROOM_PHOTO] },
    { id: "r2", accommodationId: PROPERTY, name: "Executive Twin", ratePlanCount: 1, photos: [] },
  ],
  roomPhotosRead: true,
  photos: [],
  restaurant: null,
  windows: [],
};

const ui = adminUi(getDictionary("en"), "en");

describe("what a host sent and what it did not", () => {
  const documents = businessDocumentChecklist(row);
  const items = businessMissingItems(row);

  it("crosses out the CAC certificate, shows the ID from our own origin, and calls the authority optional", () => {
    const html = renderToStaticMarkup(<DocumentChecklist rows={documents} openWord="Open" noneWord="None" />);
    const cac = html.slice(html.indexOf('data-testid="document-registration"'), html.indexOf('data-testid="document-association"'));
    expect(cac).toContain("Not sent");
    expect(cac).not.toContain("<img");
    expect(html).toContain(`src="/api/documents/${ID_DOC}"`);
    expect(html).not.toContain("supabase.co");
    const authority = html.slice(html.indexOf('data-testid="document-association"'));
    expect(authority).toContain("Optional");
    expect(authority).toContain("not counted as missing");
  });

  it("sums up only what is really missing", () => {
    const html = renderToStaticMarkup(
      <MissingBanner summary={businessMissingSummary(documents, items)} decidable anyExpected allSent="Nothing is missing." />,
    );
    expect(html).toContain("1 thing missing: CAC certificate.");
    expect(html).not.toContain("Authority to act");
  });

  it("draws every room, and says so when a room has no photograph", () => {
    const html = renderToStaticMarkup(<StaysOffer row={row} extras={extras} ui={ui} publishable={false} />);
    expect(html).toContain("Deluxe King");
    expect(html).toContain("Executive Twin");
    expect(html).toContain("No photographs of this room yet.");
    expect(html).toContain('data-testid="admin-room-photos"');
  });

  it("draws a restaurant's week Monday first, and its missing photographs", () => {
    const restaurant: BusinessQueueRow = {
      ...row,
      kind: "restaurant",
      hostType: "restaurant",
      properties: [],
      restaurant: { priceBand: 2, cuisineCount: 1, windowCount: 2 },
    };
    const html = renderToStaticMarkup(
      <RestaurantOffer
        row={restaurant}
        extras={{
          ...extras,
          roomTypes: [],
          restaurant: { priceBand: 2, cuisines: ["Nigerian"], dressCode: null, menuUrl: null, parking: true, outdoor: false, powerBackup: true },
          windows: [
            { weekday: 0, opens: "12:00:00", closes: "22:00:00", lastSeating: "21:00:00", covers: 40 },
            { weekday: 1, opens: "18:00:00", closes: "23:00:00", lastSeating: "22:00:00", covers: 30 },
          ],
        }}
        ui={ui}
      />,
    );
    expect(html.indexOf("Monday")).toBeLessThan(html.indexOf("Sunday"));
    expect(html).toContain("18:00 to 23:00");
    expect(html).toContain("No photographs of the restaurant yet.");
  });
});

const entry = `
  import { getDictionary } from "@vallo/i18n";
  import { mount } from "@/lib/testing/browser-root";
  import { adminUi } from "@/app/admin/_components/ui";
  import {
    businessDocumentChecklist,
    businessMissingItems,
    businessMissingMessage,
    businessMissingSummary,
  } from "@/lib/admin/business-review";
  import { DocumentChecklist, MissingBanner } from "@/app/admin/agents/[id]/ApplicationDocuments";
  import { StaysOffer } from "@/app/admin/businesses/[id]/BusinessOffer";
  import { BusinessReviewDecision } from "@/app/admin/businesses/BusinessDecisions";
  const row = ${JSON.stringify(row)};
  const extras = ${JSON.stringify(extras)};
  const ui = adminUi(getDictionary("en"), "en");
  const documents = businessDocumentChecklist(row);
  const items = businessMissingItems(row);
  const note = businessMissingMessage(documents, items);
  mount(
    <div id="stage" style={{ paddingInline: "16px" }}>
      <MissingBanner summary={businessMissingSummary(documents, items)} decidable anyExpected />
      <DocumentChecklist rows={documents} openWord="Open" noneWord="None" />
      <StaysOffer row={row} extras={extras} ui={ui} publishable />
      <div id="decision">
        <BusinessReviewDecision businessId={row.id} name={row.name} askFirst={note.length > 0} initialNote={note} />
      </div>
    </div>,
  );
`;

describe.skipIf(!hasBrowser && !process.env.CI)("the host application review on a phone", () => {
  it("fits inside the 16px gutter at 390px, with the missing paper crossed out", async () => {
    const css = await layoutCss("app/admin/layout.tsx", "app/admin/_components/admin-material.css");
    const { page, close } = await mountInBrowser({ entry, css, viewport: { width: 390, height: 844 } });
    try {
      await page.locator('[data-testid="application-documents"]').waitFor();
      const over = await page.evaluate(() => {
        const limit = window.innerWidth - 16 + 0.5;
        return [...document.querySelectorAll<HTMLElement>("#stage *")]
          /* A photo strip scrolls sideways inside its own box, by design. */
          .filter((el) => !el.closest("ul.overflow-x-auto") || el.matches("ul.overflow-x-auto"))
          .filter((el) => el.getBoundingClientRect().right > limit)
          .map((el) => `${el.tagName.toLowerCase()} ${(el.textContent ?? "").slice(0, 30)}`);
      });
      expect(over).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await expect(page.locator('[data-testid="document-registration"]').getByText("Not sent", { exact: true }).isVisible()).resolves.toBe(true);
      await expect(page.getByText("No photographs of this room yet.").isVisible()).resolves.toBe(true);
    } finally {
      await close();
    }
  });

  it("puts Ask for more information first, with the missing paper already named and editable", async () => {
    const css = await layoutCss("app/admin/layout.tsx", "app/admin/_components/admin-material.css");
    const { page, close } = await mountInBrowser({ entry, css, viewport: { width: 390, height: 844 } });
    try {
      const first = page.locator("#decision button").first();
      await first.waitFor();
      expect((await first.textContent())?.trim()).toBe("Ask for more information");
      expect(await first.isEnabled()).toBe(true);
      const note = page.locator("#decision textarea");
      const value = await note.inputValue();
      expect(value).toContain("CAC certificate");
      expect(value).not.toContain("authorising");
      expect(value).not.toMatch(/[\u2013\u2014]/);
      await note.fill(`${value} Thank you.`);
      expect(await note.inputValue()).toContain("Thank you.");
    } finally {
      await close();
    }
  });
});

describe("the note stays inside the action's limit", () => {
  it("is at most 400 characters", () => {
    expect(businessMissingMessage(businessDocumentChecklist(row), businessMissingItems(row)).length).toBeLessThanOrEqual(400);
  });
});

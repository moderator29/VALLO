/**
 * THE APPLICATION REVIEW SCREEN'S DOCUMENTS (1 December 2026).
 *
 * VL-AGT-14229 sent a selfie and no ID photo, and the founder could not see
 * that. Rendered for real: the ID photo row carries a cross and "Not sent",
 * the selfie row carries its photo from our own origin, the summary names
 * what is missing, and the whole thing fits a 390px phone.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { vi } from "vitest";
import { BROWSER_TEST_TIMEOUT, closeBrowser, hasBrowser, mountInBrowser, warmBrowser } from "@/lib/testing/mount-in-browser";
import { layoutCss } from "@/lib/testing/locale-fit";
import { documentChecklist, missingSummary } from "@/lib/admin/application-documents";
import { DocumentChecklist, MissingBanner } from "./ApplicationDocuments";

vi.setConfig({ testTimeout: BROWSER_TEST_TIMEOUT });
beforeAll(warmBrowser);
afterAll(closeBrowser);

const SELFIE = "00000000-0000-4000-8000-000000000002";
const ADDRESS = "00000000-0000-4000-8000-000000000003";
/* The proof of address is sent here (required since 9 December 2026), so the
   ID photo is the one thing missing, as it was on VL-AGT-14229. */
const application = {
  supplyRole: "agent",
  type: "individual",
  ownershipDocument: null,
  associationProof: null,
  documents: [
    { id: SELFIE, kind: "selfie", media: "image" as const },
    { id: ADDRESS, kind: "address", media: "pdf" as const },
  ],
};

describe("what was sent and what was not", () => {
  const rows = documentChecklist(application);

  it("marks the ID photo not sent with a cross and words, and shows the selfie from our own origin", () => {
    const html = renderToStaticMarkup(<DocumentChecklist rows={rows} openWord="Open" noneWord="None" />);
    expect(html).toContain('data-testid="document-identity"');
    expect(html).toContain("Not sent");
    expect(html).toContain('data-testid="document-not-sent"');
    expect(html).toContain(`src="/api/documents/${SELFIE}"`);
    expect(html).not.toContain("supabase.co");
    /* The ID row draws no image at all. */
    const idRow = html.slice(html.indexOf('data-testid="document-identity"'), html.indexOf('data-testid="document-selfie"'));
    expect(idRow).not.toContain("<img");
  });

  it("sums it up at the top", () => {
    const html = renderToStaticMarkup(<MissingBanner summary={missingSummary(rows)} decidable anyExpected />);
    expect(html).toContain("1 document missing: ID photo.");
    expect(html).toContain("Ask for more information");
  });

  it("names a missing proof of address on an application filed before it was asked for", () => {
    const older = documentChecklist({ ...application, documents: [{ id: SELFIE, kind: "selfie", media: "image" as const }] });
    const html = renderToStaticMarkup(<MissingBanner summary={missingSummary(older)} decidable anyExpected />);
    expect(html).toContain("2 documents missing: ID photo, Proof of address.");
    const list = renderToStaticMarkup(<DocumentChecklist rows={older} openWord="Open" noneWord="None" />);
    expect(list).toContain('data-testid="document-address"');
  });
});

const entry = `
  import { mount } from "@/lib/testing/browser-root";
  import { documentChecklist, missingSummary } from "@/lib/admin/application-documents";
  import { DocumentChecklist, MissingBanner } from "@/app/admin/agents/[id]/ApplicationDocuments";
  const rows = documentChecklist(${JSON.stringify(application)});
  mount(
    <div id="stage" style={{ paddingInline: "16px" }}>
      <MissingBanner summary={missingSummary(rows)} decidable anyExpected />
      <DocumentChecklist rows={rows} openWord="Open" noneWord="None" />
    </div>,
  );
`;

describe.skipIf(!hasBrowser && !process.env.CI)("the documents on a phone", () => {
  it("fit inside the 16px gutter at 390px", async () => {
    const css = await layoutCss("app/admin/layout.tsx", "app/admin/_components/admin-material.css");
    const { page, close } = await mountInBrowser({ entry, css, viewport: { width: 390, height: 844 } });
    try {
      await page.locator('[data-testid="application-documents"]').waitFor();
      const over = await page.evaluate(() => {
        const limit = window.innerWidth - 16 + 0.5;
        return [...document.querySelectorAll<HTMLElement>("#stage *")]
          .filter((el) => el.getBoundingClientRect().right > limit)
          .map((el) => `${el.tagName.toLowerCase()} ${(el.textContent ?? "").slice(0, 30)}`);
      });
      expect(over).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await expect(page.getByText("Not sent", { exact: true }).isVisible()).resolves.toBe(true);
    } finally {
      await close();
    }
  });
});

const decisionEntry = `
  import { getDictionary } from "@vallo/i18n";
  import { mount } from "@/lib/testing/browser-root";
  import { documentChecklist, missingDocumentsMessage } from "@/lib/admin/application-documents";
  import { ApplicationDecision } from "@/app/admin/_components/AdminActions";
  const t = getDictionary("en");
  const rows = documentChecklist(${JSON.stringify(application)});
  mount(
    <div id="stage" style={{ paddingInline: "16px" }}>
      <ApplicationDecision
        applicationId="511a42a7-92d6-43f3-a3d3-28b2bb5dec9b"
        applicantName="Olayinka"
        copy={t.admin.applications}
        common={t.admin.common}
        askFirst
        changesNote={missingDocumentsMessage(rows)}
      />
    </div>,
  );
`;

describe.skipIf(!hasBrowser && !process.env.CI)("asking for what is missing", () => {
  it("puts Ask for more information first, and opens it with the missing document named, editable", async () => {
    const css = await layoutCss("app/admin/layout.tsx", "app/admin/_components/admin-material.css");
    const { page, close } = await mountInBrowser({ entry: decisionEntry, css, viewport: { width: 390, height: 844 } });
    try {
      const first = page.locator("#stage button").first();
      await first.waitFor();
      expect((await first.textContent())?.trim()).toBe("Ask for more information");
      await first.click();
      const note = page.locator("textarea");
      await note.waitFor();
      const value = await note.inputValue();
      expect(value).toContain("photo of your ID");
      expect(value).not.toContain("selfie");
      await note.fill(`${value}\nThank you.`);
      expect(await note.inputValue()).toContain("Thank you.");
    } finally {
      await close();
    }
  });
});

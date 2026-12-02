/**
 * The answer to "needs more information", rendered for real. A business is
 * offered a slot for its registration papers as well as the identity and
 * address slots, because the CAC certificate is the commonest thing a
 * reviewer asks a business for and there was nowhere to send it. Every slot
 * says what it takes before a file is chosen, and the screen stays clean
 * under axe in Chromium.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, describe, expect, it, vi } from "vitest";
import { getDictionary } from "@vallo/i18n";
import { axe, closeAxe, hasBrowser } from "@/lib/a11y/axe";
import { BROWSER_TEST_TIMEOUT, closeBrowser, mountInBrowser, warmBrowser } from "@/lib/testing/mount-in-browser";
import { layoutCss } from "@/lib/testing/locale-fit";
import { forRespond } from "./agent-copy";

vi.mock("@/lib/agent/application-respond", () => ({ respondToReview: vi.fn() }));

const { RespondToReview } = await import("./RespondToReview");
const t = forRespond(getDictionary("en"));
const copy = t.agent.status.respond;

afterAll(closeAxe);
afterAll(closeBrowser);

const fileInputs = (html: string) => html.match(/type="file"/g)?.length ?? 0;

describe("RespondToReview", () => {
  it("offers an identity, a selfie and an address slot to a person", () => {
    const html = renderToStaticMarkup(<RespondToReview t={t} />);
    expect(fileInputs(html)).toBe(3);
    expect(html).toContain(copy.attachSelfieTitle);
    expect(html).not.toContain(copy.attachBusinessTitle);
  });

  it("adds a registration slot for a business", () => {
    const html = renderToStaticMarkup(<RespondToReview t={t} business />);
    expect(fileInputs(html)).toBe(4);
    expect(html).toContain(copy.attachBusinessTitle);
  });

  it("states the limit on every empty slot, and the selfie takes a photo only, as at registration", () => {
    const html = renderToStaticMarkup(<RespondToReview t={t} business />);
    expect(html.match(/up to 8MB/g)?.length).toBe(4);
    expect(html.match(/A photo, up to 8MB/g)?.length).toBe(1);
    expect(html).toContain('accept="image/png,image/jpeg"');
  });

  /* 1 December 2026: the review asked for a selfie and the reply had nowhere to put one. */
  it("lists what the review asked for first, under its own heading", () => {
    const html = renderToStaticMarkup(<RespondToReview t={t} asked={["selfie", "identity"]} />);
    const asked = html.slice(html.indexOf('data-testid="respond-asked"'), html.indexOf('data-testid="respond-other"'));
    expect(asked).toContain(copy.askedTitle);
    expect(asked.indexOf(copy.attachSelfieTitle)).toBeGreaterThan(-1);
    expect(asked.indexOf(copy.attachSelfieTitle)).toBeLessThan(asked.indexOf(copy.attachIdentityTitle));
    expect(asked).not.toContain(copy.attachAddressTitle);
    expect(html.indexOf(copy.attachAddressTitle)).toBeGreaterThan(html.indexOf('data-testid="respond-other"'));
    expect(fileInputs(html)).toBe(3);
  });

  it("offers an owner the proof of ownership and a firm its principal's letter", () => {
    expect(renderToStaticMarkup(<RespondToReview t={t} supplyRole="owner" />)).toContain(copy.attachOwnershipTitle);
    const firm = renderToStaticMarkup(<RespondToReview t={t} supplyRole="firm" business />);
    expect(firm).toContain(copy.attachAssociationTitle);
    expect(firm).toContain(copy.attachBusinessTitle);
  });

  it("draws no asked heading when nothing was asked for", () => {
    expect(renderToStaticMarkup(<RespondToReview t={t} />)).not.toContain(copy.askedTitle);
  });

  it.skipIf(!hasBrowser && !process.env.CI)("has no axe violations", async () => {
    const html = renderToStaticMarkup(<RespondToReview t={t} business asked={["selfie"]} />);
    expect(await axe(`<h1>Your application</h1>${html}`)).toEqual([]);
  });
});

const entry = `
  import { getDictionary } from "@vallo/i18n";
  import { mount } from "@/lib/testing/browser-root";
  import { forRespond } from "@/components/agent/agent-copy";
  import { RespondToReview } from "@/components/agent/RespondToReview";
  mount(
    <div id="stage" style={{ paddingInline: "16px" }}>
      <RespondToReview t={forRespond(getDictionary("en"))} asked={["selfie"]} />
    </div>,
  );
`;

describe.skipIf(!hasBrowser && !process.env.CI)("the reply on a phone", () => {
  it("leads with the selfie the review asked for, photo only, inside the 16px gutter at 390px", { timeout: BROWSER_TEST_TIMEOUT }, async () => {
    await warmBrowser();
    const css = await layoutCss("app/(app)/layout.tsx");
    const { page, close } = await mountInBrowser({ entry, css, viewport: { width: 390, height: 844 } });
    try {
      await page.locator('[data-testid="respond-asked"]').waitFor();
      const first = page.locator('#stage input[type="file"]').first();
      expect(await first.getAttribute("accept")).toBe("image/png,image/jpeg");
      const firstTitle = await page.locator('[data-testid="respond-asked"] .nf-door').first().textContent();
      expect(firstTitle).toContain(copy.attachSelfieTitle);
      const over = await page.evaluate(() => {
        const limit = window.innerWidth - 16 + 0.5;
        return [...document.querySelectorAll<HTMLElement>("#stage *")]
          .filter((el) => !el.classList.contains("sr-only") && el.getBoundingClientRect().right > limit)
          .map((el) => `${el.tagName.toLowerCase()} ${(el.textContent ?? "").slice(0, 30)}`);
      });
      expect(over).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    } finally {
      await close();
    }
  });
});

/**
 * THE REGISTRATION GATES, PRESSED IN A REAL BROWSER (22 November 2026).
 *
 * `register-gates.test.ts` reads the source; this mounts the forms in
 * Chromium and does what an agent standing in a compound does:
 *
 *   - the agent fills the three questions on "About you" and Continue lights,
 *     with no NIN asked (the bug that stopped agents this morning); a phone
 *     number typed halfway keeps it dark, as the server would refuse it;
 *   - screen two waits for the eleven digit NIN it draws;
 *   - a server refusal of the NIN after Finish walks back to the screen
 *     that draws the NIN box, with the sentence beside it;
 *   - the firm's second screen waits for the chosen route's own field: an
 *     uploaded letter, or a principal's address;
 *   - the home (or office) address and its uploaded proof hold Continue on
 *     the screen that draws them (9 December 2026).
 *
 * Example content only. The action is staged in the page; nothing is sent.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Page } from "playwright-core";
import {
  BROWSER_TEST_TIMEOUT,
  closeBrowser,
  hasBrowser,
  mountInBrowser,
} from "@/lib/testing/mount-in-browser";

vi.setConfig({ testTimeout: BROWSER_TEST_TIMEOUT });
beforeAll(async () => {
  if (hasBrowser) await (await import("@/lib/testing/mount-in-browser")).warmBrowser();
});
afterAll(closeBrowser);

const STATES = `[{ code: "LA", name: "Lagos" }, { code: "OY", name: "Oyo" }]`;

const entry = (form: "agent" | "firm" | "owner", startAt = 0) => `
  import { mount } from "@/lib/testing/browser-root";
  import { getDictionary } from "@vallo/i18n";
  import { forAgent, forOwner, forRegister } from "@/components/supply/supply-copy";
  import { AgentRegisterForm } from "@/components/supply/AgentRegisterForm";
  import { FirmRegisterForm } from "@/components/supply/FirmRegisterForm";
  import { OwnerRegisterForm } from "@/components/supply/OwnerRegisterForm";
  const dictionary = getDictionary("en");
  mount(${
    form === "agent"
      ? `<AgentRegisterForm t={forAgent(dictionary)} locale="en" states={${STATES}} startAt={${startAt}} />`
      : form === "owner"
        ? `<OwnerRegisterForm t={forOwner(dictionary)} states={${STATES}} startAt={${startAt}} />`
        : `<FirmRegisterForm t={forRegister(dictionary)} startAt={${startAt}} />`
  });
`;

/* A signed-in browser client whose upload lands, as `KycFlow.dom.test.tsx`
   stages it: the upload's request itself is answered by the page's catch-all
   route, so the slot fills only once a real path came back. The test page is
   not a secure context, so `crypto.randomUUID`, which names the object, is
   given a stand-in. */
const SIGNED_IN = `
  if (!crypto.randomUUID) crypto.randomUUID = () => "00000000-0000-4000-8000-" + String(Math.floor(Math.random() * 1e12)).padStart(12, "0");
  Object.defineProperty(Object.prototype, "auth", {
    value: { getUser: async () => ({ data: { user: { id: "user-9" } } }), getSession: async () => ({ data: { session: { access_token: "t" } } }) },
    configurable: true, writable: true,
  });
  Object.defineProperty(Object.prototype, "remove", { value: async () => ({ error: null }), configurable: true, writable: true });
`;

const LGAS = `async () => ({ ok: true, data: [{ code: "LA-IKJ", stateCode: "LA", name: "Ikeja" }] })`;

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 0xff, 0xd9]);

/** Chooses a file into the upload card titled `title` and waits for it to land. */
async function upload(page: Page, title: string) {
  await page.getByLabel(title, { exact: true }).setInputFiles({ name: "bill.jpg", mimeType: "image/jpeg", buffer: JPEG });
  await page.getByText("Ready to send: bill.jpg").waitFor();
}

/**
 * Fills the agent's home address on "Prove who you are". The page carries no
 * product stylesheet, so the picker's sheet is not stacked above the form and
 * a pointer click lands on the form; its options are pressed as events.
 */
async function agentHome(page: Page) {
  await page.getByLabel("Home address").fill("3 Allen Avenue, Ikeja");
  await page.getByRole("button", { name: "Choose your state" }).dispatchEvent("click");
  await page.getByRole("button", { name: "Lagos", exact: true }).dispatchEvent("click");
  await page.getByRole("button", { name: "Choose your local government" }).dispatchEvent("click");
  await page.getByRole("button", { name: "Ikeja", exact: true }).dispatchEvent("click");
}

const primary = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

describe.skipIf(!hasBrowser)("agent registration, pressed", () => {
  it("About you lets the agent on without a NIN, and holds a half phone number", async () => {
    const { page, close } = await mountInBrowser({ entry: entry("agent") });
    try {
      const go = primary(page, "Continue");
      expect(await go.isDisabled()).toBe(true);
      await page.getByLabel("Full name").fill("Ade Probe");
      await page.getByLabel("How long have you been working as an agent?").selectOption("1_2");
      await page.getByLabel("Phone number").fill("0803 12");
      expect(await go.isDisabled()).toBe(true);
      await page.getByLabel("Phone number").fill("08031234567");
      expect(await go.isDisabled()).toBe(false);
      await go.click();
      await page.getByLabel("National identity number (NIN)").waitFor();
      /* Screen two draws the NIN and waits for it. */
      expect(await primary(page, "Continue").isDisabled()).toBe(true);
      await page.getByLabel("National identity number (NIN)").fill("12345678901");
    } finally {
      await close();
    }
  });

  it("screen two waits for the home address, the state, the local government and the proof (9 December 2026)", async () => {
    const { page, close } = await mountInBrowser({
      entry: entry("agent", 1),
      init: SIGNED_IN,
      actions: { fetchLocalGovernments: LGAS },
    });
    try {
      const go = primary(page, "Continue");
      await page.getByLabel("National identity number (NIN)").fill("12345678901");
      expect(await go.isDisabled()).toBe(true);
      await page.getByLabel("Home address").fill("Ikeja");
      expect(await go.isDisabled()).toBe(true);
      await agentHome(page);
      /* Everything typed and chosen, and no proof yet: still held. */
      expect(await go.isDisabled()).toBe(true);
      expect(await page.content()).toContain("utility bill, bank statement or tenancy agreement dated in the last 3 months");
      await upload(page, "Proof of address");
      expect(await go.isDisabled()).toBe(false);
    } finally {
      await close();
    }
  });

  it("a refused NIN walks back to the screen with the NIN box and its sentence", async () => {
    const { page, close } = await mountInBrowser({
      entry: entry("agent"),
      init: SIGNED_IN,
      actions: {
        fetchLocalGovernments: LGAS,
        submitSupplyRegistration: `async () => ({ ok: false, error: "Please check the highlighted fields and try again.", fieldErrors: { nin: "Enter your 11-digit National Identity Number." } })`,
      },
    });
    try {
      await page.getByLabel("Full name").fill("Ade Probe");
      await page.getByLabel("How long have you been working as an agent?").selectOption("1_2");
      await page.getByLabel("Phone number").fill("08031234567");
      await primary(page, "Continue").click();
      await page.getByLabel("National identity number (NIN)").fill("12345678901");
      await agentHome(page);
      await upload(page, "Proof of address");
      await primary(page, "Continue").click();
      /* The fees screen: tick both boxes, then Finish. */
      const boxes = page.getByRole("checkbox");
      for (let i = 0; i < (await boxes.count()); i += 1) await boxes.nth(i).check();
      await primary(page, "Finish").click();
      await page.getByLabel("National identity number (NIN)").waitFor();
      expect(await page.content()).toContain("Enter your 11-digit National Identity Number.");
    } finally {
      await close();
    }
  });
});

describe.skipIf(!hasBrowser)("owner registration, pressed", () => {
  it("About you waits for the home address and its proof (9 December 2026)", async () => {
    const { page, close } = await mountInBrowser({ entry: entry("owner"), init: SIGNED_IN });
    try {
      const go = primary(page, "Continue");
      await page.getByLabel("Full name").fill("Ada Probe");
      await page.getByLabel("Phone number").fill("08031234567");
      await page.getByLabel("National identity number (NIN)").fill("12345678901");
      expect(await go.isDisabled()).toBe(true);
      await page.getByLabel("Your home address").fill("14 Admiralty Way, Lekki");
      expect(await go.isDisabled()).toBe(true);
      await upload(page, "Proof of address");
      expect(await go.isDisabled()).toBe(false);
    } finally {
      await close();
    }
  });
});

describe.skipIf(!hasBrowser)("firm registration, pressed", () => {
  it("the first screen waits for the office address and its proof (9 December 2026)", async () => {
    const { page, close } = await mountInBrowser({ entry: entry("firm"), init: SIGNED_IN });
    try {
      const go = primary(page, "Continue");
      await page.getByLabel("Registered company name").fill("Acme Properties Ltd");
      await page.getByLabel("RC number").fill("RC 1234567");
      await page.getByLabel("Your own full name").fill("Tunde Probe");
      await page.getByRole("textbox", { name: "Office address" }).fill("Lekki");
      expect(await go.isDisabled()).toBe(true);
      await page.getByRole("textbox", { name: "Office address" }).fill("1 Admiralty Way, Lekki");
      expect(await go.isDisabled()).toBe(true);
      await upload(page, "Proof of the office address");
      expect(await go.isDisabled()).toBe(false);
    } finally {
      await close();
    }
  });

  it("the second screen waits for the chosen route's own field", async () => {
    const { page, close } = await mountInBrowser({ entry: entry("firm", 1) });
    try {
      const go = primary(page, "Continue");
      expect(await go.isDisabled()).toBe(true);
      /* The letter route, with nothing uploaded: still held. */
      await page.getByRole("radio", { name: /Upload a letter from your principal/ }).click();
      expect(await go.isDisabled()).toBe(true);
      /* The principal route waits for a whole address. */
      await page.getByRole("radio", { name: /Have your principal confirm you/ }).click();
      expect(await go.isDisabled()).toBe(true);
      await page.getByLabel("Your principal's email address").fill("principal@firm");
      expect(await go.isDisabled()).toBe(true);
      await page.getByLabel("Your principal's email address").fill("principal@firm.ng");
      expect(await go.isDisabled()).toBe(false);
    } finally {
      await close();
    }
  });
});

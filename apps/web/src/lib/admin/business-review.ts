/**
 * WHAT A HOST APPLICATION SHOULD HAVE SENT, AND WHAT IT DID (1 December 2026).
 *
 * The business twin of `application-documents.ts`. A hotel, a guest house, a
 * shortlet operator or a restaurant was reviewed on its desk card, where the
 * papers were a list of whatever had been uploaded: nothing on the card said
 * that a registered company had sent no CAC certificate, because nothing on it
 * knew the host wizard asks for one. This is that knowledge, per host type,
 * read from the wizard itself:
 *
 *   everybody     the representative's government issued ID (`identity`,
 *                 `RepresentativeStep` in `components/host/HostWizard.tsx`).
 *   business      the CAC certificate (`registration`, `RegistrationStep`),
 *                 which `missingFrom` refuses to submit without, and the
 *                 authority to act for the business (`association`), which
 *                 the wizard offers and does not require ("Not needed if you
 *                 are named on the CAC record"), so it is drawn as optional.
 *   restaurant    the ID only. The health permit is an attestation, not an
 *                 upload, and the licence has no uploader in the wizard.
 *
 * Anything that WAS sent and is not on the list (a licence, a health permit)
 * is still shown, after it.
 *
 * And the rest of what `missingFrom` (lib/host/onboarding.ts) would refuse to
 * submit without, judged from what the review read can see, so the summary at
 * the top of the review screen and the note "Ask for more information" opens
 * with name the same things.
 *
 * Pure and client-safe, so the rules are pinned by a test and the screen only
 * draws. Staff facing English, except the note, which the host reads.
 */

import type { ExpectedDocument, SentDocument } from "./application-documents";
import { missingDocuments } from "./application-documents";
import { countOf } from "@vallo/i18n/core";
import { CONSENTS } from "../host/onboarding";

/** `business_documents.kind`, named for a reviewer rather than printed raw. */
export const BUSINESS_DOCUMENT_WORDS: Record<string, string> = {
  identity: "Government issued ID",
  registration: "CAC certificate",
  association: "Authority to act for the business",
  licence: "State hospitality licence",
  hygiene: "Health permit",
};

/** The three consents, named for a reader. Keys are `businesses.consents`. */
export const BUSINESS_CONSENT_WORDS: Record<string, string> = {
  accuracy: "The documents are genuine and the details accurate",
  terms: "Host terms and the privacy policy",
  processing: "Identity and fraud checks",
};

/** `businesses.host_type`, as a reviewer says it. */
export const HOST_TYPE_WORDS: Record<string, string> = {
  individual: "Lets a place they own, in their own name",
  business: "A registered hospitality business",
  restaurant: "A restaurant",
};

/** What the host is asked for when a document is missing. Short: the note has 400 characters. */
const DOCUMENT_ASK: Record<string, string> = {
  identity: "a clear photo of your government issued ID, all four corners in view",
  registration: "your CAC certificate, showing the RC or BN number you typed",
  association: "a signed letter authorising you to act for the business, or your employment ID",
  licence: "your current state hospitality licence",
  hygiene: "your current health permit",
};

export function businessDocumentLabel(kind: string): string {
  return BUSINESS_DOCUMENT_WORDS[kind] ?? kind.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

/** What the review read knows about a host application. `BusinessQueueRow` fits it. */
export type BusinessReviewInput = {
  kind: string;
  hostType: string | null;
  name: string;
  phone: string | null;
  address: string | null;
  city: string | null;
  stateCode: string | null;
  registeredName: string | null;
  cacNumber: string | null;
  representativeName: string | null;
  representativePhone: string | null;
  consents: Record<string, string>;
  hygieneAttestedAt: string | null;
  payoutName: string | null;
  photoCount: number;
  documents: readonly SentDocument[];
  properties: readonly { photoCount: number; hasPin: boolean; roomTypeCount: number; ratePlanCount: number }[];
  restaurant: { priceBand: number | null; windowCount: number } | null;
};

export function isRestaurantApplication(row: Pick<BusinessReviewInput, "kind" | "hostType">): boolean {
  return row.hostType === "restaurant" || row.kind === "restaurant";
}

/** The documents this host type is asked for: required ones, then optional ones. */
export function businessExpectedKinds(
  row: Pick<BusinessReviewInput, "hostType" | "cacNumber">,
): { kind: string; optional: boolean }[] {
  const out = [{ kind: "identity", optional: false }];
  /* An application from before `host_type` was recorded that typed a CAC
     number is a registered business by its own account. */
  const registered = row.hostType === "business" || (row.hostType === null && Boolean(row.cacNumber?.trim()));
  if (registered) {
    out.push({ kind: "registration", optional: false }, { kind: "association", optional: true });
  }
  return out;
}

export function businessDocumentChecklist(
  row: Pick<BusinessReviewInput, "hostType" | "cacNumber" | "documents">,
): ExpectedDocument[] {
  const wanted = businessExpectedKinds(row);
  const rows: ExpectedDocument[] = wanted.map(({ kind, optional }) => ({
    kind,
    label: businessDocumentLabel(kind),
    ask: DOCUMENT_ASK[kind] ?? businessDocumentLabel(kind).toLowerCase(),
    sent: row.documents.filter((doc) => doc.kind === kind),
    expected: true,
    ...(optional ? { optional: true } : {}),
  }));
  const wantedKinds = wanted.map((entry) => entry.kind);
  const extraKinds = [...new Set(row.documents.map((doc) => doc.kind))].filter((kind) => !wantedKinds.includes(kind));
  for (const kind of extraKinds) {
    rows.push({
      kind,
      label: businessDocumentLabel(kind),
      ask: DOCUMENT_ASK[kind] ?? businessDocumentLabel(kind).toLowerCase(),
      sent: row.documents.filter((doc) => doc.kind === kind),
      expected: false,
    });
  }
  return rows;
}

/** Something other than a document that the application should carry. */
export type MissingItem = { key: string; label: string; ask: string };

const blank = (value: string | null | undefined) => (value ?? "").trim().length === 0;

/**
 * Everything but the documents that `missingFrom` would have refused to send
 * without, as far as the review read can tell. The charges at the door and
 * the two agreements are not read here; the publish gate still checks them.
 */
export function businessMissingItems(row: BusinessReviewInput): MissingItem[] {
  const out: MissingItem[] = [];
  const need = (key: string, label: string, ask: string) => out.push({ key, label, ask });

  if (!row.hostType) need("host-type", "What kind of host they are", "what kind of host you are");

  if (blank(row.name)) need("name", "Business name", "the business name");
  if (blank(row.phone)) need("phone", "Business phone", "a business phone number");
  if (blank(row.address)) need("address", "Street address", "the street address");
  if (blank(row.city)) need("city", "City or town", "the city or town");
  if (blank(row.stateCode)) need("state", "State", "the state");

  if (row.hostType === "business") {
    if (blank(row.registeredName)) need("registered-name", "Registered business name", "the registered business name");
    if (blank(row.cacNumber)) need("cac", "CAC registration number", "your CAC registration number");
  }

  if (blank(row.representativeName)) need("representative-name", "Representative's full name", "your full name");
  if (blank(row.representativePhone)) need("representative-phone", "Representative's phone", "your phone number");

  if (isRestaurantApplication(row)) {
    if (!row.restaurant || row.restaurant.priceBand === null) need("price-band", "A price band", "a price band");
    if ((row.restaurant?.windowCount ?? 0) === 0) {
      need("service-window", "At least one service window", "at least one service window with its hours and seats");
    }
    if (!row.hygieneAttestedAt) need("hygiene", "The health permit attestation", "the health permit attestation");
    if (row.photoCount === 0) need("restaurant-photo", "At least one photo of the restaurant", "at least one photo of the restaurant");
  } else if (row.properties.length === 0) {
    need("property", "The property", "the property");
  } else {
    if (!row.properties.some((property) => property.photoCount > 0)) {
      need("property-photo", "At least one photo of the property", "at least one photo of the property");
    }
    if (!row.properties.some((property) => property.hasPin)) need("pin", "The pin on the map", "the pin on the map");
    if (row.properties.every((property) => property.roomTypeCount === 0)) {
      need("room-type", "At least one room type", "at least one room type");
    }
    if (row.properties.every((property) => property.ratePlanCount === 0)) {
      need("rate", "A rate with a cancellation policy", "a rate with a cancellation policy");
    }
  }

  if (!row.payoutName) need("bank", "A bank account for payouts", "a bank account for payouts");

  for (const consent of CONSENTS) {
    if (!row.consents[consent.id]) {
      need(`consent-${consent.id}`, `Consent: ${BUSINESS_CONSENT_WORDS[consent.id] ?? consent.id}`, `your agreement: "${consent.label}"`);
    }
  }

  return out;
}

/** "3 things missing: CAC certificate, The pin on the map, ...", or null when nothing is. */
export function businessMissingSummary(documents: readonly ExpectedDocument[], items: readonly MissingItem[]): string | null {
  const names = [...missingDocuments(documents).map((row) => row.label), ...items.map((item) => item.label)];
  if (names.length === 0) return null;
  const count = names.length === 1 ? "1 thing missing" : `${names.length} things missing`;
  return `${count}: ${names.join(", ")}`;
}

/** The decision actions refuse a note over this (`business-actions.ts`). */
export const BUSINESS_NOTE_MAX = 400;

/**
 * The note "Ask for more information" opens with when something is missing.
 * The reviewer can change every word; the host reads it as written, at the
 * top of every wizard step. It always fits the 400 characters the action
 * accepts: what does not fit is counted, and the host's own review step lists
 * every missing thing anyway.
 */
export function businessMissingMessage(documents: readonly ExpectedDocument[], items: readonly MissingItem[]): string {
  const asks = [...missingDocuments(documents).map((row) => row.ask), ...items.map((item) => item.ask)];
  if (asks.length === 0) return "";
  const head = "Thank you for applying. Before we can approve it we still need:";
  const tail = "Please open your host application, add what is missing and send it back.";
  const lines = asks.map((ask) => `- ${ask.charAt(0).toUpperCase()}${ask.slice(1)}.`);
  const fits = (body: string[]) => [head, ...body, tail].join("\n").length <= BUSINESS_NOTE_MAX;
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const rest = lines.length - i - 1;
    const more = rest > 0 ? [`- And ${rest === 1 ? "one more thing" : `${rest} more things`} your application lists.`] : [];
    if (!fits([...kept, lines[i]!, ...more])) {
      const left = lines.length - i;
      kept.push(`- And ${left === 1 ? "one more thing" : `${left} more things`} your application lists.`);
      break;
    }
    kept.push(lines[i]!);
  }
  return [head, ...kept, tail].join("\n");
}

/* ------------------------------------------------ a restaurant's readiness */

export type Check = { label: string; pass: boolean; detail: string };

/** What the restaurant readiness list reads. `BusinessQueueRow` fits it. */
export type RestaurantReadinessInput = {
  kind: string;
  city: string | null;
  area: string | null;
  stateCode: string | null;
  phone: string | null;
  photoCount: number;
  restaurant: { priceBand: number | null; cuisineCount: number; windowCount: number } | null;
};

/**
 * What this venue has, split into what stops it going live and what does not.
 *
 * The blocking half is `publishRestaurant`'s gate, restated in the reviewer's
 * words so the screen and the server cannot quietly disagree about what is
 * required. The second half is everything the page reads to be a real place
 * rather than a directory entry: none of it blocks, all of it is worth a
 * telephone call.
 */
export function restaurantChecks(row: RestaurantReadinessInput): { blocking: Check[]; thin: Check[] } {
  const windows = row.restaurant?.windowCount ?? 0;
  const cuisines = row.restaurant?.cuisineCount ?? 0;
  return {
    blocking: [
      {
        label: "A service with hours and a guest number",
        pass: windows > 0,
        detail:
          windows > 0
            ? `${countOf(windows, "serviceWindows")} on record, and every one of them seats at least one guest.`
            : "None. Every request for a table would be refused with 'that restaurant does not seat guests at that time', and the owner would watch a page that looks fine take no bookings.",
      },
      {
        label: "A city and a state",
        pass: Boolean(row.city && row.stateCode),
        detail:
          row.city && row.stateCode
            ? [row.area, row.city, row.stateCode].filter(Boolean).join(", ")
            : "Missing. Every shelf in the product finds a venue by its city and state, so this one would be live and unreachable.",
      },
      {
        label: "A phone number somebody answers",
        pass: Boolean(row.phone),
        detail: row.phone
          ? row.phone
          : "Missing. When the app is not enough, a late guest or a grown party has no way to reach the venue.",
      },
      {
        label: "First party, and not an example",
        pass: row.kind === "restaurant",
        detail:
          row.kind === "restaurant"
            ? "A restaurant on the first-party queue, so a table request can reach it."
            : "This row is not a restaurant, so it goes live from its property rather than from here.",
      },
    ],
    thin: [
      {
        label: "A price band",
        pass: (row.restaurant?.priceBand ?? 0) > 0,
        detail:
          (row.restaurant?.priceBand ?? 0) > 0
            ? `Band ${row.restaurant?.priceBand} of 4. A band, never an amount per head the venue would have to honour.`
            : "Not set. The application asks for it, so a venue without one was created by hand.",
      },
      {
        label: "What they serve",
        pass: cuisines > 0,
        detail:
          cuisines > 0
            ? `${countOf(cuisines, "cuisines")}. The first shows on the fact strip, the rest become tags.`
            : "None. The fact strip on the venue's page stays empty, which reads as a record nobody finished.",
      },
      {
        label: "Photographs of the venue",
        pass: row.photoCount > 0,
        detail:
          row.photoCount > 0
            ? `${row.photoCount} on record, cover first.`
            : "None. The page draws a Vallo category plate under a 'No photographs yet' chip, so nobody is misled, and the owner's own pictures are worth chasing in the first week.",
      },
    ],
  };
}

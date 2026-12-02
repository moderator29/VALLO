

import type { ReviewResponse } from "./application-respond-schema";

/**
 * SUP-05: what an applicant sends back when the reviewer asked for more.
 *
 * An answer in words, documents, or both; never neither, because "sent back"
 * with nothing new in it only puts the same application at the back of the
 * queue. Document paths are checked against the caller's own uid folder by
 * the action (storage RLS enforces the same on the upload itself).
 */
export const RESPONSE_MAX_CHARS = 2000;

/** One of each kind the reply offers (1 December 2026: six slots, was three). */
export const RESPONSE_MAX_DOCUMENTS = 6;

/**
 * The kinds an applicant may file against their own application: every kind
 * the review screen can mark missing (`lib/admin/application-documents.ts`,
 * the ID, the selfie, an owner's proof of ownership, a firm's letter from its
 * principal, a business's registration) and the proof of address. Each is
 * allowed by `agent_documents_kind_known`, and an `ownership` row filed here
 * names its application, which `agent_documents_property_kinds_name_a_listing`
 * accepts. `mandate` names a listing, so it is never filed from here.
 */
export const RESPONSE_DOCUMENT_KINDS = ["identity", "selfie", "address", "business", "ownership", "association"] as const;

export type ResponseKind = (typeof RESPONSE_DOCUMENT_KINDS)[number];

export function isResponseKind(kind: string): kind is ResponseKind {
  return (RESPONSE_DOCUMENT_KINDS as readonly string[]).includes(kind);
}

/**
 * The documents a reviewer's own words name, so a reply to "your selfie is
 * blurry" leads with the selfie even when one was sent. Conservative on
 * purpose: a slot listed first that was not asked for costs a scroll, and a
 * slot that was asked for is offered either way.
 */
const NAMED: readonly (readonly [ResponseKind, RegExp])[] = [
  ["identity", /\bID\b|\b(?:NIN slip|[Ii]dentity document|[Pp]assport|[Dd]river's licen[cs]e|[Vv]oter's card)/],
  ["selfie", /\bselfie\b|photo of your face/i],
  ["address", /proof of address|utility bill/i],
  ["business", /\bCAC\b|business registration/i],
  ["ownership", /\bownership\b|certificate of occupancy|\bdeed\b/i],
  ["association", /\bprincipal\b/i],
];

export function kindsNamedIn(note: string | null | undefined): ResponseKind[] {
  const text = note ?? "";
  return NAMED.filter(([, pattern]) => pattern.test(text)).map(([kind]) => kind);
}

/**
 * The upload slots the reply offers, in order: what the review asked for
 * first (missing on the review screen, then named in the note), then the
 * rest. Everybody is offered the ID, the selfie and the proof of address; a
 * business or a firm its registration; an owner the proof of ownership; a
 * firm the letter from its principal. Anything asked for is offered even if
 * the form would not otherwise offer it.
 */
export function responseSlots(application: {
  supplyRole: string | null;
  type: string;
  asked: readonly string[];
}): { kind: ResponseKind; asked: boolean }[] {
  const base: ResponseKind[] = ["identity", "selfie", "address"];
  if (application.type === "business" || application.supplyRole === "firm") base.push("business");
  if (application.supplyRole === "owner") base.push("ownership");
  if (application.supplyRole === "firm") base.push("association");
  const asked = [...new Set(application.asked)].filter(isResponseKind);
  return [
    ...asked.map((kind) => ({ kind, asked: true })),
    ...base.filter((kind) => !asked.includes(kind)).map((kind) => ({ kind, asked: false })),
  ];
}

/** Every document path must sit in the caller's own folder. */
export function pathsBelongTo(userId: string, documents: ReviewResponse["documents"]): boolean {
  const prefix = `${userId}/`;
  return documents.every((doc) => doc.path.startsWith(prefix) && !doc.path.includes(".."));
}

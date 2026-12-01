/**
 * WHAT AN APPLICATION SHOULD HAVE SENT, AND WHAT IT DID (1 December 2026).
 *
 * The founder opened VL-AGT-14229 and could not tell that the ID photo was
 * missing: the desk printed "1 document" and a chip for the selfie, so a
 * reviewer had to know from memory what the form asks for to notice what was
 * not there. This is that memory written down, per form:
 *
 *   agent   the ID photo and the selfie (`idPath`, `selfiePath` in
 *           `lib/supply/registration.ts`, filed as `identity` and `selfie`
 *           by `registration-actions.ts`).
 *   owner   the proof of ownership, when they said they hold a document
 *           (`ownershipPath`, filed as `ownership`). An owner who answered
 *           "none" was never asked for one, so nothing is missing.
 *   firm    the letter from their principal, when they chose the letter
 *           route (`letterPath`, filed as `association`). The principal
 *           route has no upload: the principal is written to instead.
 *   older   the six step form, before `supply_role`: the ID and the selfie,
 *           and the business registration for a business.
 *
 * Pure, so the rules are pinned by a test and the review screen only draws.
 * Anything that WAS sent and is not on the list is still shown, after it.
 */

export type SentDocument = { id: string; kind: string; media: "image" | "pdf" | "file" };

export type ExpectedDocument = {
  kind: string;
  /** What a reviewer calls it. Staff facing, English. */
  label: string;
  /** What the applicant is asked for when it is missing. */
  ask: string;
  /** Every file of this kind that was sent, newest last as filed. Empty: not sent. */
  sent: SentDocument[];
  /** False for a document that was sent but that this form does not ask for. */
  expected: boolean;
  /**
   * Asked for, but the form lets them go without it (a host's authority to
   * act for the business). Drawn with its cross when it is not there, never
   * counted as missing and never put in the note.
   */
  optional?: boolean;
};

const LABEL: Record<string, string> = {
  identity: "ID photo",
  selfie: "Selfie",
  ownership: "Proof of ownership",
  association: "Letter from their principal",
  business: "Business registration",
  address: "Proof of address",
};

const ASK: Record<string, string> = {
  identity:
    "a clear photo of your ID (NIN slip or card, international passport, driver's licence or voter's card), the document itself with all four corners in view",
  selfie: "a clear selfie: a live photo of your face, in good light, not a photo of a photo",
  ownership: "a photo or scan of the ownership document you told us you hold",
  association: "the signed letter from your principal confirming you work with them",
  business: "your CAC registration certificate",
  address: "a proof of address dated in the last three months, in your name",
};

export function documentLabel(kind: string): string {
  return LABEL[kind] ?? kind.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

export function expectedKinds(application: {
  supplyRole: string | null;
  type: string;
  ownershipDocument: string | null;
  associationProof: string | null;
}): string[] {
  switch (application.supplyRole) {
    case "agent":
      return ["identity", "selfie"];
    case "owner":
      return application.ownershipDocument && application.ownershipDocument !== "none" ? ["ownership"] : [];
    case "firm":
      return application.associationProof === "letter" ? ["association"] : [];
    default:
      return application.type === "business" ? ["identity", "selfie", "business"] : ["identity", "selfie"];
  }
}

export function documentChecklist(application: {
  supplyRole: string | null;
  type: string;
  ownershipDocument: string | null;
  associationProof: string | null;
  documents: readonly SentDocument[];
}): ExpectedDocument[] {
  const wanted = expectedKinds(application);
  const rows: ExpectedDocument[] = wanted.map((kind) => ({
    kind,
    label: documentLabel(kind),
    ask: ASK[kind] ?? documentLabel(kind).toLowerCase(),
    sent: application.documents.filter((doc) => doc.kind === kind),
    expected: true,
  }));
  const extraKinds = [...new Set(application.documents.map((doc) => doc.kind))].filter((kind) => !wanted.includes(kind));
  for (const kind of extraKinds) {
    rows.push({
      kind,
      label: documentLabel(kind),
      ask: ASK[kind] ?? documentLabel(kind).toLowerCase(),
      sent: application.documents.filter((doc) => doc.kind === kind),
      expected: false,
    });
  }
  return rows;
}

export function missingDocuments(rows: readonly ExpectedDocument[]): ExpectedDocument[] {
  return rows.filter((row) => row.expected && !row.optional && row.sent.length === 0);
}

/** "1 document missing: ID photo", or null when nothing is. */
export function missingSummary(rows: readonly ExpectedDocument[]): string | null {
  const missing = missingDocuments(rows);
  if (missing.length === 0) return null;
  const count = missing.length === 1 ? "1 document missing" : `${missing.length} documents missing`;
  return `${count}: ${missing.map((row) => row.label).join(", ")}`;
}

/**
 * The note "Ask for more information" opens with when something is missing.
 * The reviewer can change every word before it is sent; the applicant reads
 * it as written (`reviewAgentApplication`, decision `request_changes`).
 */
export function missingDocumentsMessage(rows: readonly ExpectedDocument[]): string {
  const missing = missingDocuments(rows);
  if (missing.length === 0) return "";
  const lines = missing.map((row) => `- ${row.ask.charAt(0).toUpperCase()}${row.ask.slice(1)}.`);
  return [
    `Thank you for applying. To finish checking your application we still need ${missing.length === 1 ? "one more document" : `${missing.length} more documents`}:`,
    ...lines,
    "Please open your application, add what is missing and send it back to us. We review it as soon as it arrives.",
  ].join("\n");
}

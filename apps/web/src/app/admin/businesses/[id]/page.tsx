import type { Metadata } from "next";
import Link from "next/link";
import { getDictionary } from "@vallo/i18n";
import { BackButton } from "@/components/site/BackButton";
import { BannerOnArrival } from "@/components/ui/BannerOnArrival";
import { ReviewCallAction } from "@/components/calls/admin/ReviewCallAction";
import { getLocale } from "@/lib/locale";
import { resolveSession } from "@/lib/actions/session";
import { getBusinessReview } from "@/lib/admin/business-queries";
import { BUSINESS_TIER_NAME, asBusinessTier } from "@/lib/admin/business-ladder";
import { decisionsOffered, isOwnBusiness } from "@/lib/admin/business-decision";
import {
  HOST_TYPE_WORDS,
  businessDocumentChecklist,
  businessMissingItems,
  businessMissingMessage,
  businessMissingSummary,
  isRestaurantApplication,
} from "@/lib/admin/business-review";
import { DocumentChecklist, MissingBanner } from "../../agents/[id]/ApplicationDocuments";
import { PageHead, Panel } from "../../_components/panels";
import { adminUi } from "../../_components/ui";
import { BusinessLadder, ConsentRows, DecisionHistory, PayoutValue } from "../BusinessCard";
import { BusinessReviewDecision, PublishControl } from "../BusinessDecisions";
import { RestaurantOffer, StaysOffer } from "./BusinessOffer";

export const metadata: Metadata = {
  title: "Host application under review",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * ONE HOST APPLICATION, EVERYTHING ABOUT IT, IN ORDER (1 December 2026).
 *
 * The agent application got its own review screen (`/admin/agents/[id]`) and
 * a hotel, a guest house, a shortlet operator or a restaurant was still read
 * on a card on its desk, where the papers were whatever had been uploaded and
 * nothing said what had NOT been. This is the same screen for a business,
 * and what the businesses desk rows, the queue's chevron and the queue's
 * "Take it" open. Top to bottom, as the review is done:
 *
 *   what is missing, said first, in words and with a cross (never colour alone)
 *   1. what they sent: every document the host wizard asks for, each one's
 *      photo, or a cross and "Not sent" (`lib/admin/business-review.ts`)
 *   2. who they are: the business, the representative and the level
 *   3. what guests will book: every property and room with its photographs,
 *      or the restaurant's profile, week and photographs
 *   4. the money and the permissions: the bank name returned, the three
 *      consents, the attestations and every decision so far
 *   5. the decision, through the EXISTING `approveBusiness`,
 *      `requestMoreInfo` and `rejectBusiness` and nothing else. When something
 *      is missing, asking for it is the first button and its note is written
 *      already, naming what; every word can be changed.
 *   6. after approval: the four checks and going live, as on the desk.
 *
 * Examples (`is_demo`) and partner venues are not read here, as the desk
 * leaves them out. Papers are streamed from our own origin by
 * `/api/documents/<id>` behind the staff door; no storage URL reaches it.
 */
const CHECKS: readonly string[] = [
  "The ID is the representative's government issued document itself (passport, driver's licence, NIN slip or card, or voter's card), not a screenshot, with all four corners in view, sharp and not edited.",
  "The name on the ID is the representative named on the application.",
  "For a registered business: the CAC certificate shows the registered name and the RC or BN number typed here. Compare both with the free CAC public search.",
  "If the representative is not on the CAC record, the authority to act names them and the business and is signed.",
  "The bank name returned belongs to the representative or the business. A mismatch is a prompt to look, never a refusal on its own.",
  "The photographs are of this place and these rooms (or this restaurant), not stock pictures or another venue.",
  "If anything is missing or unclear, ask for more information. Refuse only with a reason they can read.",
];

export default async function BusinessReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const raw = await searchParams;
  const locale = await getLocale();
  const t = getDictionary(locale);
  const common = t.admin.common;
  const ui = adminUi(t, locale);
  const back = <BackButton fallback="/admin/businesses" surface="round" />;

  const read = await getBusinessReview(id);
  if (read.state !== "ok" || !read.data) {
    return (
      <div className="nf-console">
        <PageHead lead={back} title="Host application under review" />
        <Panel title={read.state !== "ok" ? "This application could not be opened" : "There is no host application with this id"}>
          <p className="nf-body-sm text-[var(--nf-content-secondary)]">
            {read.state !== "ok"
              ? common.unavailableBody
              : "It may be an example, a partner venue or a draft nobody has sent. Find it on the businesses desk by its name, city, email, phone or CAC number."}
          </p>
          <Link href="/admin/businesses" className="nf-chip mt-sm inline-flex">
            Open the businesses desk
          </Link>
        </Panel>
      </div>
    );
  }

  const { row, extras } = read.data;
  /* Who is reading, so a reviewer's own business is drawn without the
     controls the actions would refuse them. The founder may decide their own. */
  const session = await resolveSession();
  const founder =
    session.state === "signed-in" ? (await session.supabase.rpc("am_i_founder" as never)).data === true : false;
  const own = session.state === "signed-in" && !founder && isOwnBusiness(row.ownerId, session.user.id);
  const offered = own ? [] : decisionsOffered(row.status);
  const decidable = offered.length > 0;
  const restaurant = isRestaurantApplication(row);
  const publishable = !own && restaurant && row.status === "APPROVED";
  const propertiesPublishable = !own && (row.status === "APPROVED" || row.status === "PUBLISHED");

  const documents = businessDocumentChecklist(row);
  const items = businessMissingItems(row);
  const summary = businessMissingSummary(documents, items);
  const note = businessMissingMessage(documents, items);
  const tier = asBusinessTier(row.verificationTier);
  const claim = typeof raw.claim === "string" ? raw.claim : null;
  const kind = ui.columnLabel("businessKind", row.kind);
  const sent = row.submittedAt ? `Sent ${ui.when(row.submittedAt)}` : `Started ${ui.when(row.createdAt)}`;

  return (
    <div className="nf-console" data-testid="business-review">
      <BannerOnArrival message={claim === "taken" ? t.platform.queueDesk.claimTaken : null} />
      <PageHead lead={back} title={row.name} lede={`${kind}. ${sent}.`} trail={<ui.StatusChip status={row.status} />} />
      {row.resubmission ? (
        <p className="nf-caption mt-2xs">Sent again after a decision. The decisions so far are in part 4.</p>
      ) : null}

      {/* What is missing, first, in words and with a cross. */}
      <MissingBanner
        summary={summary}
        decidable={decidable}
        anyExpected
        allSent="Nothing the host application asks for is missing."
      />

      <Panel title="1. Look at what they sent" className="mt-sm">
        <DocumentChecklist rows={documents} openWord="Open" noneWord="Nothing was uploaded." />
      </Panel>

      <Panel title="2. Check who they are" className="mt-sm">
        <details className="mb-sm" open={decidable} data-testid="business-checks">
          <summary className="cursor-pointer text-[length:var(--nf-text-caption)] font-semibold text-[var(--nf-content-primary)]">
            What to check before you decide
          </summary>
          <ol className="mt-xs list-decimal space-y-2xs pl-lg text-[length:var(--nf-text-caption)] leading-relaxed text-[var(--nf-content-secondary)]">
            {CHECKS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ol>
        </details>
        <ui.DetailSection title="The business">
          <ui.DetailRow label="Kind" value={kind} />
          <ui.DetailRow label="Host type" value={row.hostType ? (HOST_TYPE_WORDS[row.hostType] ?? row.hostType) : null} />
          <ui.DetailRow label="Name" value={row.name} />
          <ui.DetailRow label="Registered name" value={row.registeredName} />
          <ui.DetailRow label="CAC number" value={row.cacNumber} />
          <ui.DetailRow label="Tax id" value={row.tin} />
          <ui.DetailRow label="Address" value={row.address} />
          <ui.DetailRow label="Area, city and state" value={[row.area, row.city, row.stateCode].filter(Boolean).join(", ")} />
          <ui.DetailRow label="Business phone" value={row.phone} />
          <ui.DetailRow label="Business email" value={row.email} />
        </ui.DetailSection>
        <ui.DetailSection title="The representative">
          <ui.DetailRow label="Representative" value={row.representativeName} />
          <ui.DetailRow label="Their phone" value={row.representativePhone} />
          <ui.DetailRow label="Account" value={row.ownerName} />
        </ui.DetailSection>
        <ui.DetailSection title="Verification">
          <ui.DetailRow
            label="Level"
            value={tier === 0 ? "No check recorded yet" : `Level ${tier} of 4, ${BUSINESS_TIER_NAME[tier].toLowerCase()}`}
          />
          <ui.DetailRow label="Verified mark" value={row.verified ? "Yes, from the identity check" : "No"} />
        </ui.DetailSection>
      </Panel>

      <Panel title={restaurant ? "3. Look at the restaurant" : "3. Look at what guests will book"} className="mt-sm">
        {restaurant ? (
          <RestaurantOffer row={row} extras={extras} ui={ui} />
        ) : (
          <StaysOffer row={row} extras={extras} ui={ui} publishable={propertiesPublishable} />
        )}
      </Panel>

      <Panel title="4. Check the payout and the permissions" className="mt-sm">
        <ui.DetailSection title="Payout">
          <ui.DetailRow label="Bank name returned" value={<PayoutValue row={row} />} />
        </ui.DetailSection>
        <ui.DetailSection title="Permissions and statements">
          <ConsentRows row={row} ui={ui} />
          <ui.DetailRow
            label="Hygiene attestation"
            value={
              row.hygieneAttestedAt
                ? `Stated ${ui.when(row.hygieneAttestedAt)} by ${row.representativeName ?? "the representative"}`
                : null
            }
          />
          <ui.DetailRow label="Licence attestation" value={row.licenceAttestedAt ? `Stated ${ui.when(row.licenceAttestedAt)}` : null} />
          {row.reviewNotes ? <ui.DetailRow label="Last note sent" value={row.reviewNotes} /> : null}
          {row.reviewedAt ? <ui.DetailRow label="Last decided" value={ui.when(row.reviewedAt)} /> : null}
        </ui.DetailSection>
        <DecisionHistory row={row} ui={ui} />
      </Panel>

      <Panel title="5. Decide" className="mt-sm">
        {own ? (
          <p className="nf-caption" role="note" data-testid="business-own">
            This business is yours, so another reviewer decides it, records its checks and puts it on the shelf. Every
            decision is in the audit log.
          </p>
        ) : decidable ? (
          <div data-testid="business-decision">
            <ul className="grid gap-2xs text-[length:var(--nf-text-caption)] leading-relaxed text-[var(--nf-content-secondary)]">
              {offered.includes("approve") ? (
                <li>
                  <strong className="text-[var(--nf-content-primary)]">Approve</strong>: everything checks out. They are told,
                  and their place can then go live from part 6.
                </li>
              ) : null}
              <li>
                <strong className="text-[var(--nf-content-primary)]">Ask for more information</strong>: something is missing or
                unclear. They read your note at the top of their application, fix it and send it back.
                {note ? " The note is written for you, naming what is missing; change anything before you send it." : ""}
              </li>
              <li>
                <strong className="text-[var(--nf-content-primary)]">Refuse</strong>: they cannot be approved. Say why; it is the
                only explanation they get.
              </li>
            </ul>
            <BusinessReviewDecision
              businessId={row.id}
              name={row.name}
              offered={offered}
              askFirst={note.length > 0}
              initialNote={note}
            />
            {/* VC1: a review call with the owner (KYC scope, both switches on). */}
            <ReviewCallAction caseKind="business_verification" caseId={row.id} />
          </div>
        ) : (
          <p className="text-[length:var(--nf-text-body-sm)] text-[var(--nf-content-secondary)]">
            {row.status === "PUBLISHED"
              ? restaurant
                ? "Live, and taking tables."
                : "Live, and open to guests."
              : row.status === "SUSPENDED"
                ? "Suspended. A review decision does not lift a suspension."
                : row.status === "DRAFT"
                  ? "Still a draft. Nothing has been sent to review."
                  : "Closed."}{" "}
            {common.inAuditLog}
          </p>
        )}
      </Panel>

      <Panel title="6. After approval: the checks and going live" className="mt-sm">
        <BusinessLadder row={row} ui={ui} own={own} />
        {publishable ? <PublishControl target={{ kind: "restaurant", businessId: row.id }} label={row.name} /> : null}
        {!restaurant && !propertiesPublishable ? (
          <p className="nf-caption mt-sm">A property goes live from part 3 once the business is approved.</p>
        ) : null}
      </Panel>
    </div>
  );
}

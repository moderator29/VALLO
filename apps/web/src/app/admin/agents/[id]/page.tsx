import type { Metadata } from "next";
import Link from "next/link";
import { getDictionary } from "@vallo/i18n";
import { BackButton } from "@/components/site/BackButton";
import { BannerOnArrival } from "@/components/ui/BannerOnArrival";
import { ReviewCallAction } from "@/components/calls/admin/ReviewCallAction";
import { getLocale } from "@/lib/locale";
import { getAgentApplication, type ApplicationView } from "@/lib/admin/queries";
import { listStates, readLocalGovernment } from "@/lib/places/queries";
import { getVerificationLadders } from "@/lib/admin/verification-queries";
import {
  documentChecklist,
  missingDocuments,
  missingDocumentsMessage,
  missingSummary,
} from "@/lib/admin/application-documents";
import { DocumentChecklist, MissingBanner } from "./ApplicationDocuments";
import { ApplicationDecision } from "../../_components/AdminActions";
import { fill } from "../../_components/copy";
import { PageHead, Panel } from "../../_components/panels";
import { adminUi } from "../../_components/ui";
import { RegistrationSection, VerificationLadderPanel, registrationWords } from "../application-parts";

export const metadata: Metadata = {
  title: "Application under review",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * ONE APPLICATION, EVERYTHING ABOUT IT, IN ORDER (1 December 2026).
 *
 * The founder's first real applications: he could not see the ID photo, the
 * selfie, the NIN, the phone, the email, the experience, the fees or the
 * agency details in one place, and he could not see what was MISSING. This
 * screen is what the queue's chevron, the queue's "Take it" and every row of
 * the applications desk open. It reads top to bottom as the review is done:
 *
 *   what is missing, said first, in words and with a cross (never colour alone)
 *   1. what they sent: every document the form asks for, each one's photo, or
 *      a cross and "Not sent"
 *   2. who they are: the identity number as the desk has always shown it, and
 *      how to reach them
 *   3. what they declared: role, experience, fees, agency, payout
 *   4. the decision: Approve, Ask for more information, Reject, through the
 *      existing `reviewAgentApplication` and nothing else. When a document is
 *      missing, asking for it is the first button and its note is written
 *      already, naming what is missing; every word can be changed.
 *
 * PHOTOS. Each image is streamed from our own origin by `/api/documents/<id>`
 * behind the staff door, uncached, one audit row per view, exactly as the
 * verification desk's "Identity at a glance" draws them. No storage URL, signed
 * or not, reaches this page.
 */
const CHECKS: readonly string[] = [
  "The ID photo is the document itself (NIN slip or card, passport, driver's licence or voter's card), not a screenshot or a photo of a screen, with all four corners in view, sharp and not edited.",
  "The selfie is a live photo of a real face and it is the same person as the photo on the ID.",
  "The name on the ID is the name on the application. A different order or a missing middle name is fine; a different person is not.",
  "The NIN is eleven digits. If you cannot match it to the ID, ask for more information rather than guess.",
  "The proof of address is a utility bill, bank statement or tenancy agreement dated in the last 3 months, with all four corners in view, and it shows the address they gave us (for a firm, the office address).",
  "The phone and email look like theirs, and what they declared (experience, fees, agency) is believable for where they work.",
  "If anything is missing or unclear, ask for more information. Reject only with a reason they can read.",
];

/**
 * THE AREA, LOCAL GOVERNMENT AND STATE IN WORDS (9 December 2026).
 *
 * The registration forms store the local government's CODE in `city` and the
 * state's code in `state_code`, so the desk printed "la_ikeja, LA". Both are
 * named from the reference tables here; a value that is not a code (the older
 * six step form typed its city freehand) is shown as it was given.
 */
async function placeLine(application: ApplicationView): Promise<string> {
  const [states, lga] = await Promise.all([
    application.stateCode ? listStates() : Promise.resolve([]),
    application.city ? readLocalGovernment(application.city) : Promise.resolve(null),
  ]);
  const state = states.find((row) => row.code === application.stateCode)?.name ?? application.stateCode;
  return [application.area, lga?.name ?? application.city, state].filter(Boolean).join(", ");
}

export default async function ApplicationReviewPage({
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
  const copy = t.admin.applications;
  const common = t.admin.common;
  const ui = adminUi(t, locale);
  const back = <BackButton fallback="/admin/agents" surface="round" />;

  const read = await getAgentApplication(id);
  if (read.state !== "ok" || !read.data) {
    return (
      <div className="nf-console">
        <PageHead lead={back} title="Application under review" />
        <Panel title={read.state !== "ok" ? "This application could not be opened" : "There is no application with this id"}>
          <p className="nf-body-sm text-[var(--nf-content-secondary)]">
            {read.state !== "ok"
              ? common.unavailableBody
              : "It may have been withdrawn. Find it on the applications desk by its reference, name, email or phone."}
          </p>
          <Link href="/admin/agents" className="nf-chip mt-sm inline-flex">
            Open the applications desk
          </Link>
        </Panel>
      </div>
    );
  }

  const application = read.data;
  const f = copy.fields;
  const decidable =
    application.status === "SUBMITTED" ||
    application.status === "UNDER_REVIEW" ||
    application.status === "MORE_INFO_REQUIRED";
  const checklist = documentChecklist(application);
  const missing = missingDocuments(checklist);
  const summary = missingSummary(checklist);
  const [ladders, place] = await Promise.all([
    application.status === "APPROVED" ? getVerificationLadders([application.id]) : Promise.resolve(null),
    placeLine(application),
  ]);
  const ladder = ladders?.state === "ok" ? (ladders.data.get(application.id) ?? null) : null;
  const claim = typeof raw.claim === "string" ? raw.claim : null;
  const role = application.supplyRole
    ? (copy.roleNames[application.supplyRole as keyof typeof copy.roleNames] ?? application.supplyRole)
    : application.type === "business"
      ? copy.business
      : copy.individual;

  return (
    <div className="nf-console" data-testid="application-review">
      <BannerOnArrival message={claim === "taken" ? t.platform.queueDesk.claimTaken : null} />
      <PageHead
        lead={back}
        title={application.fullName ?? application.businessName ?? copy.nameMissing}
        lede={`${role}. ${fill(copy.submittedWhen, { when: ui.when(application.submittedAt ?? application.createdAt) })}.`}
        trail={<ui.StatusChip status={application.status} />}
      />
      <p className="nf-numeric mt-2xs text-[length:var(--nf-text-overline)] text-[var(--nf-content-muted)]">
        {application.reference}
      </p>

      {/* What is missing, first, in words and with a cross. */}
      <MissingBanner summary={summary} decidable={decidable} anyExpected={checklist.some((row) => row.expected)} />

      <Panel title="1. Look at what they sent" className="mt-sm">
        <DocumentChecklist rows={checklist} openWord={copy.documentOpen} noneWord={copy.documentsNone} />
      </Panel>

      <Panel title="2. Check who they are" className="mt-sm">
        <details className="mb-sm" open={decidable} data-testid="application-checks">
          <summary className="cursor-pointer text-[length:var(--nf-text-caption)] font-semibold text-[var(--nf-content-primary)]">
            What to check before you decide
          </summary>
          <ol className="mt-xs list-decimal space-y-2xs pl-lg text-[length:var(--nf-text-caption)] leading-relaxed text-[var(--nf-content-secondary)]">
            {CHECKS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ol>
        </details>
        <ui.DetailSection title={copy.sections.identity}>
          <ui.DetailRow label={f.documentType} value={application.idType ? application.idType.toUpperCase() : null} />
          <ui.DetailRow label={f.documentNumber} value={application.idNumber} />
        </ui.DetailSection>
        <ui.DetailSection title={copy.sections.personal}>
          <ui.DetailRow label={f.fullName} value={application.fullName} />
          <ui.DetailRow label={f.phone} value={application.phone} />
          <ui.DetailRow label={f.email} value={application.email} />
          {/* Their own home (an agent's or an owner's) since 9 December 2026;
              a firm's office is under what they declared. An owner's state
              and local government are the property's, so they are drawn
              there and not here. */}
          <ui.DetailRow label={f.address} value={application.address} />
          {application.supplyRole === "owner" ? null : <ui.DetailRow label={f.location} value={place} />}
        </ui.DetailSection>
        <p className="mt-sm text-[length:var(--nf-text-caption)] text-[var(--nf-content-secondary)]">
          Their documents also wait on the verification desk, where each one is approved on its own.{" "}
          <Link href={`/admin/kyc?q=${encodeURIComponent(application.reference)}`} className="font-semibold underline">
            Open their ID checks
          </Link>
        </p>
      </Panel>

      <Panel title="3. Check what they declared" className="mt-sm">
        <RegistrationSection application={application} copy={copy} words={registrationWords(t, locale)} place={place} ui={ui} />
        <ui.DetailSection title={copy.sections.business}>
          {application.type === "business" ? (
            <>
              <ui.DetailRow label={f.businessName} value={application.businessName} />
              <ui.DetailRow label={f.rcNumber} value={application.businessRc} />
            </>
          ) : (
            <ui.DetailRow label={f.business} value={copy.asIndividual} />
          )}
        </ui.DetailSection>
        <ui.DetailSection title={copy.sections.payout}>
          <ui.DetailRow label={f.bank} value={application.bankName} />
          <ui.DetailRow label={f.accountNumber} value={application.accountNumber} />
          <ui.DetailRow label={f.accountName} value={application.accountName} />
        </ui.DetailSection>
        <ui.DetailSection title={copy.sections.review}>
          <ui.DetailRow label={f.terms} value={application.agreedTerms ? copy.termsAgreed : copy.termsNotAgreed} />
          <ui.DetailRow label={f.applied} value={ui.when(application.createdAt)} />
          {application.reviewNotes ? <ui.DetailRow label={f.lastNote} value={application.reviewNotes} /> : null}
          {application.applicantResponse ? <ui.DetailRow label={f.applicantAnswer} value={application.applicantResponse} /> : null}
          {application.reviewedAt ? <ui.DetailRow label={f.lastReviewed} value={ui.when(application.reviewedAt)} /> : null}
        </ui.DetailSection>
      </Panel>

      <Panel title="4. Decide" className="mt-sm">
        {decidable ? (
          <div data-testid="application-decision">
            <ul className="grid gap-2xs text-[length:var(--nf-text-caption)] leading-relaxed text-[var(--nf-content-secondary)]">
              <li>
                <strong className="text-[var(--nf-content-primary)]">{copy.approve}</strong>: everything checks out. Their workspace opens and they are told.
              </li>
              <li>
                <strong className="text-[var(--nf-content-primary)]">{copy.requestChanges}</strong>: something is missing or unclear. They read your message, fix it and send it back.
                {missing.length > 0 ? " The message is written for you, naming what is missing; change anything before you send it." : ""}
              </li>
              <li>
                <strong className="text-[var(--nf-content-primary)]">{copy.reject}</strong>: they cannot be approved. Say why; it is the only explanation they get.
              </li>
            </ul>
            <ApplicationDecision
              applicationId={application.id}
              applicantName={application.fullName ?? copy.thisApplicant}
              copy={copy}
              common={common}
              askFirst={missing.length > 0}
              {...(missing.length > 0 ? { changesNote: missingDocumentsMessage(checklist) } : {})}
            />
            <ReviewCallAction caseKind="agent_application" caseId={application.id} />
          </div>
        ) : (
          <p className="text-[length:var(--nf-text-body-sm)] text-[var(--nf-content-secondary)]">
            {fill(copy.decidedWhen, { when: ui.when(application.reviewedAt) })} {common.inAuditLog}
          </p>
        )}
        {ladder ? <VerificationLadderPanel ladder={ladder} copy={t.admin.verification} common={common} ui={ui} /> : null}
      </Panel>
    </div>
  );
}

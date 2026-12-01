import type { ReactNode } from "react";
import Link from "next/link";
import type { Dictionary } from "@vallo/i18n/core";
import { UiIcon } from "@/design-system/icons/UiIcon";
import type { ListingMandates, MandateStep } from "@/lib/admin/reads/listings";
import { DocumentViewer } from "../../_components/DocumentViewer";
import { Panel } from "../../_review/parts";
import { MandateDecision } from "../MandateDecision";

/**
 * THE STEPS TO GO LIVE, IN ORDER, WITH WHERE THIS LISTING STANDS ON EACH
 * (1 December 2026).
 *
 * A listing goes live in four steps and the review screen showed one button.
 * The founder could not see that an agent's or a firm's listing also needs the
 * owner's written mandate, filed, approved and in date, before it can be
 * published, so an approval that stayed "approved, not live" looked like a
 * fault. Each step says done, waiting or blocked, in words and with a mark
 * (never colour alone):
 *
 *   1. Check the listing: the sections below (photos, details, place, costs,
 *      the lister, the checklist).
 *   2. Approve it: the decision bar under this panel (`reviewListing`).
 *   3. The owner's mandate, for an agent or a firm: filed, approved, in date.
 *      A waiting mandate is decided right here with the mandate desk's own
 *      control (`MandateDecision`), its paper opened in the in-app viewer.
 *   4. Publish: approving publishes straight away when every gate allows;
 *      otherwise the bar's Publish button does, once the gates are met.
 *
 * Nothing here decides anything on its own: every control is an existing one.
 */
type Mark = "done" | "now" | "blocked" | "later";

const MARK: Record<Mark, { icon: "verified" | "close" | "clock" | "info"; word: string; tone: string }> = {
  done: { icon: "verified", word: "Done", tone: "bg-[var(--nf-status-approved-surface)] text-[var(--nf-status-approved)]" },
  now: { icon: "info", word: "Do this now", tone: "bg-[var(--nf-brand-tint-1)] text-[var(--nf-brand-primary)]" },
  blocked: { icon: "close", word: "Blocked", tone: "bg-[var(--nf-status-rejected-surface)] text-[var(--nf-status-rejected)]" },
  later: { icon: "clock", word: "Not yet", tone: "bg-[var(--nf-surface-secondary)] text-[var(--nf-content-muted)]" },
};

function Step({ n, title, mark, children }: { n: number; title: string; mark: Mark; children?: ReactNode }) {
  const m = MARK[mark];
  return (
    <li className="rounded-md border border-[var(--nf-border-subtle)] p-sm" data-testid={`golive-step-${n}`} data-mark={mark}>
      <div className="flex flex-wrap items-center gap-xs">
        <span className="nf-numeric text-[length:var(--nf-text-overline)] text-[var(--nf-content-muted)]">{n}</span>
        <span className="min-w-0 flex-1 text-[length:var(--nf-text-body-sm)] font-semibold text-[var(--nf-content-primary)]">{title}</span>
        <span className={`inline-flex items-center gap-3xs rounded-sm px-xs py-3xs text-[length:var(--nf-text-overline)] font-semibold ${m.tone}`}>
          <UiIcon name={m.icon} size={14} />
          {m.word}
        </span>
      </div>
      {children ? <div className="mt-2xs text-[length:var(--nf-text-caption)] leading-relaxed text-[var(--nf-content-secondary)]">{children}</div> : null}
    </li>
  );
}

export function mandateWords(step: MandateStep, day: (iso: string) => string): { mark: Mark; line: string } {
  switch (step.state) {
    case "not_needed":
      return { mark: "done", line: "Not needed: the owner listed it themselves." };
    case "live":
      return {
        mark: "done",
        line: `Approved${step.mandate.expiresOn ? `, in date until ${day(step.mandate.expiresOn)}` : ", with no end date"}. Signed by ${step.mandate.principalName}.`,
      };
    case "pending":
      return { mark: "now", line: `Filed by the lister for ${step.mandate.principalName} and waiting on you. Open the paper, confirm the owner, then approve or refuse it here.` };
    case "expired":
      return { mark: "blocked", line: `The approved mandate ran out on ${day(step.mandate.expiresOn ?? "")}. The lister has to file a renewal before this can go live.` };
    case "rejected":
      return {
        mark: "blocked",
        line: `Refused${step.mandate.rejectionReason ? `: ${step.mandate.rejectionReason}` : ""}. The lister has to file a new one before this can go live.`,
      };
    case "missing":
      return { mark: "blocked", line: "Not filed. An agent or firm listing needs the owner's written mandate, filed, approved and in date, before it can be published. The lister files it from their listing." };
  }
}

export function GoLiveSteps({
  status,
  mandates,
  step,
  day,
  copy,
}: {
  status: string;
  mandates: ListingMandates | null;
  step: MandateStep | null;
  day: (iso: string) => string;
  copy: Dictionary["complianceBeneficialOwnership"];
}) {
  const approved = status === "APPROVED" || status === "PUBLISHED";
  const live = status === "PUBLISHED";
  const mandate = step ? mandateWords(step, day) : null;
  const pending = step?.state === "pending" ? step.mandate : null;
  const paper = pending ? (mandates?.mandates.find((row) => row.id === pending.id)?.document ?? null) : null;
  const mandateBlocks = mandate !== null && mandate.mark !== "done";

  return (
    <Panel title="Steps to go live">
      <ol className="grid gap-xs" data-testid="golive-steps">
        <Step n={1} title="Check the listing" mark={approved ? "done" : "now"}>
          Open each section below: photos, details, place, costs, the lister and the checklist.
        </Step>
        <Step n={2} title="Approve it" mark={approved ? "done" : status === "MORE_INFO_REQUIRED" ? "later" : "now"}>
          {approved
            ? "Approved."
            : status === "MORE_INFO_REQUIRED"
              ? "Sent back to the lister for changes. Approve it once they send it back."
              : "Use Your decision below. Approving publishes it straight away when every gate allows."}
        </Step>
        <Step n={3} title="The owner's mandate" mark={mandate ? mandate.mark : "later"}>
          {mandate ? mandate.line : "Could not be read just now. Open the mandates on the listings desk."}
          {pending ? (
            <div className="mt-xs grid gap-xs">
              {paper ? (
                <DocumentViewer
                  documentId={paper.id}
                  media={paper.media}
                  label="Open the mandate paper"
                  title="The owner's mandate"
                  className="nf-chip w-fit text-[length:var(--nf-text-overline)]"
                />
              ) : (
                <p>No paper attached to it.</p>
              )}
              <MandateDecision mandateId={pending.id} copy={copy} />
            </div>
          ) : null}
          {!mandate ? (
            <Link href="/admin/listings" className="mt-2xs inline-block font-semibold underline">
              Open the listings desk
            </Link>
          ) : null}
        </Step>
        <Step n={4} title="Publish" mark={live ? "done" : approved && !mandateBlocks ? "now" : approved ? "blocked" : "later"}>
          {live
            ? "Live in search."
            : approved && mandateBlocks
              ? "Waiting on the owner's mandate above. Publish once it is approved and in date."
              : approved
                ? "Press Publish below. If it is still held back, the banner names every gate that is missing."
                : "Happens when you approve, if every gate allows."}
        </Step>
      </ol>
    </Panel>
  );
}

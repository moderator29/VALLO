import type { Metadata } from "next";
import Link from "next/link";
import { getDictionary } from "@vallo/i18n";
import { BackButton } from "@/components/site/BackButton";
import { BannerOnArrival } from "@/components/ui/BannerOnArrival";
import { getLocale } from "@/lib/locale";
import { getReport } from "@/lib/admin/queries";
import { getOpenContestsByReport } from "@/lib/admin/reads/review-contests";
import { ReportCard } from "../../../_lanes/ReportsLane";
import { PageHead, Panel } from "../../../_components/panels";
import { adminUi } from "../../../_components/ui";

export const metadata: Metadata = {
  title: "Report under review",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * ONE REPORT, EVERYTHING ABOUT IT (1 December 2026).
 *
 * The queue used to open a report by searching the Reports lane for the first
 * forty characters of what the reporter wrote, which found the report when the
 * words were unique and a list of strangers when they were not. Now the queue's
 * chevron, its "Take it" and every row of the Reports lane open this screen:
 * what was reported and by whom, a link to the thing itself and to the people
 * it is about, the other reports about the same thing, what to check, and the
 * decision, which is the lane's own `ReportCard` (so `resolveReport` and the
 * review contest's own decision, unchanged).
 */
const CHECKS: readonly string[] = [
  "Open what was reported and read it yourself. Decide on what it shows, not on the report alone.",
  "Look at the other reports about the same thing below: one person once, or many people over time.",
  "Payment outside Vallo, a suspected scam or anything unsafe is answered within four hours. Pick it up first.",
  "Mark it in review while you look, so nobody else starts on it.",
  "Resolve it when action was taken; dismiss it with a reason when there was nothing to act on.",
];

function targetHref(targetType: string, targetId: string): string | null {
  switch (targetType.toLowerCase()) {
    case "listing":
      return `/admin/listings/${targetId}`;
    case "user":
    case "profile":
    case "social_profile":
      return `/admin/people/${targetId}`;
    default:
      return null;
  }
}

export default async function ReportReviewPage({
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
  const copy = t.admin.reports;
  const common = t.admin.common;
  const ui = adminUi(t, locale);
  const back = <BackButton fallback="/admin/queue?tab=reports" surface="round" />;

  const read = await getReport(id);
  if (read.state !== "ok" || !read.data) {
    return (
      <div className="nf-console">
        <PageHead lead={back} title="Report under review" />
        <Panel title={read.state !== "ok" ? "This report could not be opened" : "There is no report with this id"}>
          <p className="nf-body-sm text-[var(--nf-content-secondary)]">
            {read.state !== "ok" ? common.unavailableBody : "It may have been withdrawn by the person who made it."}
          </p>
          <Link href="/admin/queue?tab=reports" className="nf-chip mt-sm inline-flex">
            Open the reports
          </Link>
        </Panel>
      </div>
    );
  }

  const report = read.data;
  const open = report.status === "open" || report.status === "reviewing";
  const contests = open && report.targetType === "review" ? await getOpenContestsByReport([report.id]) : null;
  const contest = contests?.get(report.id);
  const target = targetHref(report.targetType, report.targetId);
  const claim = typeof raw.claim === "string" ? raw.claim : null;

  return (
    <div className="nf-console" data-testid="report-review">
      <BannerOnArrival message={claim === "taken" ? t.platform.queueDesk.claimTaken : null} />
      <PageHead
        lead={back}
        title={ui.columnLabel("reportCategory", report.category)}
        lede={`About a ${ui.columnLabel("reportTarget", report.targetType).toLowerCase()}, reported by ${report.reporterName}, ${ui.when(report.createdAt)}.`}
        trail={<ui.StatusChip status={report.status} />}
      />

      <Panel title="1. What was reported" className="mt-sm">
        <ui.DetailSection title="The report">
          <ui.DetailRow label="What they said" value={<span className="whitespace-pre-wrap">{report.reason}</span>} />
          <ui.DetailRow label="Reason they chose" value={report.category ? ui.columnLabel("reportCategory", report.category) : null} />
          <ui.DetailRow label="Reported" value={ui.when(report.createdAt)} />
          <ui.DetailRow
            label="Reported by"
            value={
              <Link href={`/admin/people/${report.reporterId}`} className="font-semibold underline">
                {report.reporterName}
              </Link>
            }
          />
        </ui.DetailSection>
        <ui.DetailSection title="What it is about">
          <ui.DetailRow label="Kind" value={ui.columnLabel("reportTarget", report.targetType)} />
          <ui.DetailRow
            label="Open it"
            value={
              target ? (
                <Link href={target} className="font-semibold underline">
                  Open the {ui.columnLabel("reportTarget", report.targetType).toLowerCase()}
                </Link>
              ) : (
                <span className="nf-numeric break-words">{report.targetId}</span>
              )
            }
          />
          <ui.DetailRow
            label="The people it is about"
            value={
              report.subjectIds === null ? (
                "Could not be read just now."
              ) : report.subjectIds.length === 0 ? null : (
                <span className="flex flex-wrap gap-xs">
                  {report.subjectIds.map((subject, index) => (
                    <Link key={subject} href={`/admin/people/${subject}`} className="nf-chip text-[length:var(--nf-text-overline)]">
                      Open their file{report.subjectIds && report.subjectIds.length > 1 ? ` ${index + 1}` : ""}
                    </Link>
                  ))}
                </span>
              )
            }
          />
        </ui.DetailSection>
        <ui.DetailSection title="Other reports about the same thing">
          {report.others.length === 0 ? (
            <p className="nf-body-sm text-[var(--nf-content-secondary)]">None. This is the only report about it.</p>
          ) : (
            <ul className="grid gap-2xs" data-testid="report-others">
              {report.others.map((other) => (
                <li key={other.id}>
                  <Link href={`/admin/queue/reports/${other.id}`} className="nf-body-sm underline">
                    {ui.columnLabel("reportCategory", other.category)}, {ui.statusLabel(other.status).toLowerCase()}, {ui.when(other.createdAt)}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </ui.DetailSection>
      </Panel>

      <Panel title="2. What to check" className="mt-sm">
        <ol className="list-decimal space-y-2xs pl-lg text-[length:var(--nf-text-caption)] leading-relaxed text-[var(--nf-content-secondary)]">
          {CHECKS.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      </Panel>

      <section className="mt-sm" aria-label="3. Decide">
        <h2 className="nf-admin-section-title">3. Decide</h2>
        <ul className="nf-queue-list mt-xs">
          <ReportCard report={report} copy={copy} common={common} ui={ui} {...(contest ? { contest } : {})} />
        </ul>
      </section>
    </div>
  );
}

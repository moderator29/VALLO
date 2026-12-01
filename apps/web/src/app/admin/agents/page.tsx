import type { Metadata } from "next";
import { getDictionary } from "@vallo/i18n";
import { getLocale } from "@/lib/locale";
import { getAgentApplications, type ApplicationView } from "@/lib/admin/queries";
import { documentChecklist, missingSummary } from "@/lib/admin/application-documents";
import { adminUi, type AdminUi } from "../_components/ui";
import { PageHead } from "../_components/panels";
import { QueueTable, type QueueRowData } from "../_components/QueueTable";
import {
  QueueFilters,
  queueNarrowed,
  readQueueQuery,
  type QueueStatusOption,
} from "../_components/QueueFilters";
import { Constants } from "@/lib/supabase/database.types";

export async function generateMetadata(): Promise<Metadata> {
  const t = getDictionary(await getLocale());
  return { title: t.admin.applications.title, robots: { index: false, follow: false } };
}

export const dynamic = "force-dynamic";

/**
 * Agent applications, the list.
 *
 * EVERY ROW OPENS ITS OWN REVIEW SCREEN (1 December 2026). Each application
 * used to unfold its whole card under its row, which on a phone was a very
 * long page with nine applications' NIN numbers on it at once, and the unified
 * queue could only point here by a search. Now a row, the queue's chevron and
 * the queue's "Take it" all open `/admin/agents/<id>`: everything the person
 * sent, their photos, what is missing, the checks in order and the decision.
 * The row itself says what is missing, so a reviewer sees it before opening.
 */

/**
 * The chips, from `agent_application_status`.
 *
 * Seven values including DRAFT, which no bucket on this screen holds. It is
 * offered anyway and returns nothing, because a chip list built from the enum
 * is a chip list that cannot go stale, and an operator who picks it learns
 * something true: drafts are not submitted and are not the console's business.
 */
function statusFilters(ui: AdminUi): readonly QueueStatusOption[] {
  return Constants.public.Enums.agent_application_status.map((value) => ({
    value,
    label: ui.statusLabel(value),
  }));
}

export default async function AdminAgentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const locale = await getLocale();
  const t = getDictionary(locale);
  const copy = t.admin.applications;
  const common = t.admin.common;
  const ui = adminUi(t, locale);

  /* The shared queue frame. This queue read the newest thirty waiting and ten
     decided and printed all of them, with no way to search a name, so an
     operator asked "what happened to Adaeze's application" had to scroll. No
     pager here on purpose: see the note on `getAgentApplications`. */
  const params = await searchParams;
  const query = readQueueQuery(params);
  const narrowed = queueNarrowed(query);
  const applications = await getAgentApplications({
    ...(query.q ? { q: query.q } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.from ? { from: query.from } : {}),
    ...(query.to ? { to: query.to } : {}),
  });

  if (applications.state !== "ok") {
    return (
      <div className="nf-console">
        <PageHead title={copy.title} lede={copy.lede} />
        <ui.QueueUnavailable />
      </div>
    );
  }

  const { waiting, decided } = applications.data;
  // Changes requested sits with the applicant, not with us, so it stays visible
  // in the list but is not counted as work waiting on the console.
  const onUs = waiting.filter((item) => item.status !== "MORE_INFO_REQUIRED").length;

  return (
    <div className="nf-console">
      <PageHead title={copy.title} lede={copy.lede} trail={<ui.WaitingBadge count={onUs} />} />

      <QueueFilters
        base="/admin/agents"
        query={query}
        common={common}
        statuses={statusFilters(ui)}
        searchPlaceholder="Search by name, reference, email or phone"
      />

      {waiting.length === 0 && decided.length === 0 && narrowed ? (
        /* A SEARCH THAT MATCHED NOTHING IS NOT A CLEARANCE. This drew the
           emerald tick, so "all clear" was shown over a queue that may hold
           hundreds of rows, none of them matching. The third state says what
           this actually is: the result of the operator's own filter. */
        <ui.QueueEmpty
          title={common.noMatchTitle}
          body={common.noMatchBody}
          state="no-match"
        />
      ) : waiting.length === 0 ? (
        /* Narrowed, this section says nothing at all: "nothing is waiting" is
           false to somebody who has just asked to see the decided ones, and the
           one no-match panel above already answers for the screen. */
        narrowed ? null : (
          /* A TICK IS EARNED, AND HERE IT IS EARNED EXACTLY. An emerald tick on
             "nothing is waiting" means somebody cleared this queue. That is
             true when applications have been decided and it is a lie when none
             has ever arrived, which is the state this table is in today.
             `decided` answers it without another read. F2-056. */
          <ui.QueueEmpty
            title={copy.emptyTitle}
            body={copy.emptyBody}
            everHadRows={decided.length > 0}
          />
        )
      ) : (
        <QueueTable
          heads={t.uiCommon.console.table}
          label="Agent applications"
          rows={waiting.map((application) => applicationRow(application, ui))}
        />
      )}

      {decided.length > 0 && (
        <section className="mt-xl">
          <h2 className="nf-admin-section-title">{common.recentlyDecided}</h2>
          <QueueTable
          heads={t.uiCommon.console.table}
          label="Agent applications"
          rows={decided.map((application) => applicationRow(application, ui))}
        />
        </section>
      )}
    </div>
  );
}

/** The dense row an application takes in the console table. */
function applicationRow(application: ApplicationView, ui: AdminUi): QueueRowData {
  const missing = missingSummary(documentChecklist(application));
  return {
    id: application.id,
    href: `/admin/agents/${application.id}`,
    /* What is missing, on the row, before anybody opens it. */
    ...(missing ? { sub: missing } : {}),
    reference: application.reference,
    type: "Agent",
    icon: "user",
    title: application.fullName ?? application.businessName ?? application.reference,
    place: [application.city, application.stateCode].filter(Boolean).join(", "),
    /* The door they came through first: an owner is not an "individual agent". */
    detail:
      application.supplyRole === "owner"
        ? "Owner registration"
        : application.supplyRole === "agent"
          ? "Agent registration"
          : application.supplyRole === "firm"
            ? "Firm registration"
            : application.type === "business"
              ? "Business agent"
              : "Individual agent",
    detailSub: application.email ?? undefined,
    status: application.status,
    statusLabel: ui.statusLabel(application.status),
    submitted: ui.when(application.submittedAt ?? application.createdAt),
  };
}

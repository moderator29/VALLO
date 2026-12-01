import { UiIcon } from "@/design-system/icons/UiIcon";
import type { ExpectedDocument } from "@/lib/admin/application-documents";
import { DocumentViewer } from "../../_components/DocumentViewer";

/*
 * The first two things an application's review screen shows (1 December
 * 2026): what is missing, in words and with a cross, and every document the
 * form asks for, each with its photo or a cross and "Not sent". Never colour
 * alone: every state carries an icon and a word. Photos come from our own
 * origin (`/api/documents/<id>`, staff only, uncached, one audit row per view).
 */

export function MissingBanner({
  summary,
  decidable,
  anyExpected,
  allSent = "Every document this form asks for was sent.",
}: {
  summary: string | null;
  decidable: boolean;
  anyExpected: boolean;
  /** What the banner says when nothing is missing. The business review says it of the whole application. */
  allSent?: string;
}) {
  return (
    <div
      role="status"
      data-testid="application-missing"
      className={`mt-sm flex items-start gap-xs rounded-md border p-sm ${
        summary
          ? "border-[var(--nf-status-rejected)] bg-[var(--nf-status-rejected-surface)] text-[var(--nf-status-rejected)]"
          : "border-[var(--nf-status-approved)] bg-[var(--nf-status-approved-surface)] text-[var(--nf-status-approved)]"
      }`}
    >
      <UiIcon name={summary ? "close" : "verified"} size={20} className="mt-3xs shrink-0" />
      <p className="min-w-0 break-words text-[length:var(--nf-text-body-sm)] font-semibold">
        {summary
          ? `${summary}.${decidable ? " Ask them for it with Ask for more information below." : ""}`
          : anyExpected
            ? allSent
            : "This form asks for no document upload."}
      </p>
    </div>
  );
}

export function DocumentChecklist({
  rows,
  openWord,
  noneWord,
}: {
  rows: readonly ExpectedDocument[];
  openWord: string;
  noneWord: string;
}) {
  return (
    <ul className="grid gap-sm" data-testid="application-documents">
      {rows.map((row) => (
        <DocumentRow key={row.kind} row={row} openWord={openWord} />
      ))}
      {rows.length === 0 ? <li className="nf-body-sm text-[var(--nf-content-secondary)]">{noneWord}</li> : null}
    </ul>
  );
}

/** One document the form asks for: its photo, or a cross and "Not sent". */
function DocumentRow({ row, openWord }: { row: ExpectedDocument; openWord: string }) {
  const sent = row.sent.length > 0;
  return (
    <li className="rounded-md border border-[var(--nf-border-subtle)] p-sm" data-testid={`document-${row.kind}`}>
      <div className="flex flex-wrap items-center gap-xs">
        <span className="text-[length:var(--nf-text-body-sm)] font-semibold text-[var(--nf-content-primary)]">{row.label}</span>
        {sent ? (
          <span className="inline-flex items-center gap-3xs rounded-sm bg-[var(--nf-status-approved-surface)] px-xs py-3xs text-[length:var(--nf-text-overline)] font-semibold text-[var(--nf-status-approved)]">
            <UiIcon name="verified" size={14} />
            Sent
          </span>
        ) : (
          <span
            className="inline-flex items-center gap-3xs rounded-sm bg-[var(--nf-status-rejected-surface)] px-xs py-3xs text-[length:var(--nf-text-overline)] font-semibold text-[var(--nf-status-rejected)]"
            data-testid="document-not-sent"
          >
            <UiIcon name="close" size={14} />
            Not sent
          </span>
        )}
        {!row.expected ? (
          <span className="text-[length:var(--nf-text-overline)] text-[var(--nf-content-muted)]">Sent although this form does not ask for it</span>
        ) : row.optional ? (
          <span className="text-[length:var(--nf-text-overline)] text-[var(--nf-content-muted)]">Optional</span>
        ) : null}
      </div>
      {sent ? (
        <div className="mt-xs grid grid-cols-1 gap-sm sm:grid-cols-2">
          {row.sent.map((doc) => (
            <figure key={doc.id} className="grid gap-2xs">
              {doc.media === "image" ? (
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-md border border-[var(--nf-border-subtle)] bg-[var(--nf-surface-secondary)]">
                  {/* eslint-disable-next-line @next/next/no-img-element -- streamed from our own origin behind staff auth, never optimised or cached */}
                  <img src={`/api/documents/${doc.id}`} alt={row.label} className="absolute inset-0 h-full w-full object-contain" loading="lazy" />
                </div>
              ) : (
                <p className="text-[length:var(--nf-text-caption)] text-[var(--nf-content-secondary)]">
                  {doc.media === "pdf" ? "A PDF. Open it to look at it." : "A file. Open it to look at it."}
                </p>
              )}
              <figcaption>
                <DocumentViewer
                  documentId={doc.id}
                  media={doc.media}
                  label={`${row.label}: ${openWord.toLowerCase()} full size`}
                  title={row.label}
                  className="nf-chip text-[length:var(--nf-text-overline)]"
                />
              </figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <p className="mt-2xs text-[length:var(--nf-text-caption)] text-[var(--nf-content-secondary)]">
          {row.optional
            ? "They have not sent this. The form lets them go without it, so it is not counted as missing."
            : "They have not sent this yet. Ask for it with Ask for more information."}
        </p>
      )}
    </li>
  );
}

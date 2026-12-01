import Link from "next/link";
import type { ReactNode } from "react";
import { BackButton } from "@/components/site/BackButton";
import { STAFF_SCOPE_LABEL, type StaffAccess, type StaffScope } from "@/lib/admin/guard";
import type { ManualSlug } from "@/lib/admin/manual/chapters";
import { JOB_DESCRIPTIONS, type StaffPosition } from "@/lib/admin/staff-positions";
import { groupsFor, labelFor, type AdminGroup, type NavViewer } from "./nav";
import { PageHead } from "./panels";
import { ScrollRow } from "./ScrollRow";

/**
 * TRACK K: THE RESTRICTED CONSOLE A STAFF MEMBER SEES.
 *
 * Not the operator's rail with rows hidden: a separate, short frame that
 * names only the desks this person was given, plus the handbook. Nothing on
 * it links anywhere else, and every desk it links to asks the database again
 * (`requireAdmin(scope)`), so a hand-typed address to any other desk answers
 * with the refusal it always gave.
 */
export const STAFF_DESK: Record<StaffScope, string> = {
  listing_approval: "/admin/listings",
  kyc_review: "/admin/kyc",
  moderation: "/admin/queue",
  support: "/admin/support",
  agreements: "/admin/agreements",
  guarantee: "/admin/agreements#claims",
  finance: "/admin/money",
  compliance: "/admin/compliance",
  operations: "/admin/operations",
  trust_safety: "/admin/cases",
  roommates: "/admin/roommates",
  circle: "/admin/circle",
  analyst: "/admin/trust",
  business_development: "/admin/business-development",
  social_media: "/admin/social-media",
  marketing: "/admin/marketing",
  content: "/admin/content",
  technical: "/admin/technical",
  support_lead: "/admin/support-lead",
};

/** The other desks a scope opens, beyond its front door. */
export const STAFF_EXTRA_DESKS: Partial<Record<StaffScope, { href: string; label: string }[]>> = {
  agreements: [{ href: "/admin/offers", label: "Offers and deals" }],
  finance: [
    { href: "/admin/payments", label: "Payments" },
    { href: "/admin/chargebacks", label: "Chargebacks" },
  ],
  moderation: [
    { href: "/admin/blocked-terms", label: "Blocked terms" },
    { href: "/admin/cases", label: "Cases" },
  ],
  trust_safety: [
    { href: "/admin/trust", label: "Trust overview" },
    { href: "/admin/appeals", label: "Appeals" },
    { href: "/admin/roommates", label: "Roommates" },
    { href: "/admin/circle", label: "Circle" },
  ],
  roommates: [{ href: "/admin/cases?module=roommates", label: "Roommates cases" }],
  circle: [{ href: "/admin/cases?module=circle", label: "Circle cases" }],
  support: [{ href: "/admin/cases", label: "Cases" }],
  operations: [
    { href: "/admin/call-usage", label: "Call usage" },
    { href: "/admin/alerts", label: "Alerts" },
    { href: "/admin/bookings", label: "Bookings" },
    { href: "/admin/bookings/visits", label: "Visits" },
    { href: "/admin/oversight", label: "Team oversight" },
    { href: "/admin/account-deletions", label: "Account deletions" },
  ],
  support_lead: [{ href: "/admin/account-deletions", label: "Account deletions" }],
  marketing: [{ href: "/admin/account-deletions", label: "Account deletions" }],
  /* Listing stats: the read-only analyst reads the Listings desk too. */
  analyst: [{ href: "/admin/analytics/listings", label: "Listing analytics" }],
};

/** The manual chapter written for a position, where one exists (the slugs of `lib/admin/manual/chapters.ts`). */
export const POSITION_GUIDE: Partial<Record<StaffPosition, ManualSlug>> = {
  business_development_executive: "business-development",
  social_media_manager: "social-media",
  marketing_manager: "marketing",
  content_manager: "content",
  technical_administrator: "technical",
  customer_support_lead: "support-lead",
};

export function StaffFrame({
  staff,
  name,
  escalate,
  escalationsWaiting = 0,
  counts = {},
  children,
}: {
  staff: StaffAccess;
  name: string;
  /**
   * The Escalate button (15 November 2026), mounted by `admin/layout.tsx`:
   * the same one the operator's bar carries, so a staff member on any desk
   * can hand up what they cannot or may not decide.
   */
  escalate?: ReactNode;
  /** How many escalations wait on this person, for the count on the Escalations link. */
  escalationsWaiting?: number;
  /** The live queue counts (`getQueueCounts`), for the figure beside each desk that carries one. */
  counts?: Readonly<Record<string, number | undefined>>;
  children: ReactNode;
}) {
  return (
    <div className="nf-console nf-staff-frame" data-testid="staff-console">
      <header className="nf-panel nf-panel--card block p-card">
        {/* The way back, as the operator's console bar draws it: every desk
            goes to `/admin` and a record to its desk (`route-parents.ts`).
            This frame had none, so a staff member on a desk had only the
            desk buttons below and the browser. */}
        <div className="flex items-center gap-sm">
          <BackButton fallback="/admin" surface="round" />
          <div className="min-w-0 flex-1">
            <p className="nf-caption text-[var(--nf-content-secondary)]">
              Vallo console · {staff.position ? JOB_DESCRIPTIONS[staff.position].title : "staff"}
            </p>
            <p className="font-semibold">{name}</p>
          </div>
          {staff.handbookAcknowledged ? escalate : null}
        </div>
        {/* One sideways row on a phone (`ScrollRow`, the fade says it goes
            on); the wrapping cloud of buttons it was took half the screen
            above every desk. From 1024 it wraps as before. */}
        <ScrollRow label="Your desks" className="nf-admin-deskrow mt-inline">
          <ul className="flex flex-wrap gap-xs">
            <li>
              <Link className="nf-btn nf-btn--glass nf-btn--sm" href="/admin/my-desk">
                My desk
              </Link>
            </li>
            <li>
              <Link className="nf-btn nf-btn--glass nf-btn--sm" href="/admin">
                Console
              </Link>
            </li>
            {staff.handbookAcknowledged ? (
              <li>
                <Link
                  className="nf-btn nf-btn--glass nf-btn--sm"
                  href="/admin/escalations"
                  data-testid="staff-escalations-link"
                  aria-label={escalationsWaiting > 0 ? `Escalations, ${escalationsWaiting} waiting on you` : "Escalations"}
                >
                  Escalations
                  {escalationsWaiting > 0 ? (
                    <span className="nf-admin-nav__count" aria-hidden="true">
                      {escalationsWaiting}
                    </span>
                  ) : null}
                </Link>
              </li>
            ) : null}
            <li>
              <Link className="nf-btn nf-btn--glass nf-btn--sm" href="/admin/handbook">
                Handbook
              </Link>
            </li>
            <li>
              <Link className="nf-btn nf-btn--glass nf-btn--sm" href="/admin/handbook/position">
                Your role
              </Link>
            </li>
            <li>
              <Link className="nf-btn nf-btn--glass nf-btn--sm" href="/admin/manual">
                Staff manual
              </Link>
            </li>
            <li>
              <Link className="nf-btn nf-btn--glass nf-btn--sm" href="/settings/help">
                Help and support
              </Link>
            </li>
            {staff.handbookAcknowledged
              ? staff.scopes.flatMap((scope) => [
                  <li key={scope}>
                    <Link className="nf-btn nf-btn--glass nf-btn--sm" href={STAFF_DESK[scope]}>
                      {STAFF_SCOPE_LABEL[scope]}
                    </Link>
                  </li>,
                  ...(STAFF_EXTRA_DESKS[scope] ?? []).map((desk) => (
                    <li key={desk.href}>
                      <Link className="nf-btn nf-btn--glass nf-btn--sm" href={desk.href}>
                        {desk.label}
                      </Link>
                    </li>
                  )),
                ])
              : null}
          </ul>
        </ScrollRow>
        {!staff.handbookAcknowledged ? (
          <p className="nf-body mt-inline" role="status">
            Read and acknowledge the staff handbook to unlock your desks.
          </p>
        ) : null}
      </header>
      {/* On a phone the full map of what this access opens follows the desk
          (`.nf-staff-frame` in admin.css) rather than standing between the
          operator and the work; from 1024 it stays above, as it was. */}
      {staff.handbookAcknowledged ? <StaffMenu staff={staff} counts={counts} /> : null}
      <div className="nf-staff-frame__work mt-block">{children}</div>
    </div>
  );
}


/** This staff member, as the menu reads a viewer (`nav.ts`). */
export function viewerFor(staff: StaffAccess): NavViewer {
  return {
    isAdmin: staff.isAdmin,
    isSuperAdmin: staff.isSuperAdmin,
    scopes: staff.scopes,
    position: staff.position,
  };
}

/**
 * EVERYTHING THIS PERSON'S ACCESS OPENS (15 November 2026).
 *
 * The founder's brief: "in each admin desk make all things they have access
 * to be in their nav and buttons for them to easy navigate". The buttons
 * above are the few places everybody goes and the front door of each access
 * area. They were the WHOLE menu, and they are not the whole of what a staff
 * member may open: a support agent holds `support`, which opens the member
 * file, account recovery, the pages that fail and the unified queue, and
 * none of those had a way in from this frame.
 *
 * So the console's own map is drawn here, filtered to this person
 * (`groupsFor`), in the rail's own groups and order. Nothing is listed that
 * their access does not open, and a group left with nothing in it is not
 * drawn. The desks still ask the database again, every time.
 */
function StaffMenu({ staff, counts }: { staff: StaffAccess; counts: Readonly<Record<string, number | undefined>> }) {
  const groups: AdminGroup[] = groupsFor(viewerFor(staff));
  if (groups.length === 0) return null;
  return (
    <nav aria-label="Everything your access opens" className="nf-staff-menu nf-panel nf-panel--card block mt-block p-card" data-testid="staff-menu">
      <h2 className="nf-h4">Everything your access opens</h2>
      <p className="nf-caption text-[var(--nf-content-secondary)]">
        Every desk your access areas open, in the order the console lists them. A desk you cannot open is not here.
      </p>
      <div className="mt-inline grid gap-inline">
        {groups.map((group) => (
          <div key={group.key}>
            <p className="nf-caption text-[var(--nf-content-secondary)]">{group.label}</p>
            <ul className="mt-3xs flex flex-wrap gap-xs">
              {group.sections.flatMap((section) =>
                section.items.map((item) => {
                  const waiting = (item.countKeys ?? []).reduce((total, key) => total + (counts[key] ?? 0), 0);
                  return (
                    <li key={item.key}>
                      <Link
                        className="nf-btn nf-btn--glass nf-btn--sm"
                        href={item.href}
                        aria-label={waiting > 0 ? `${labelFor(item)}, ${waiting} waiting` : undefined}
                      >
                        {labelFor(item)}
                        {waiting > 0 ? (
                          <span className="nf-admin-nav__count" aria-hidden="true">
                            {waiting}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  );
                }),
              )}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}

/** The console's front page for a staff member. */
export function StaffHome({ staff }: { staff: StaffAccess }) {
  return (
    <div className="nf-admin-stack" data-testid="staff-home">
      {/* The console's one header (`PageHead`, AD-01), then the card that says
          what this person's access covers and opens their desks. */}
      <PageHead title={staff.position ? `Your console: ${JOB_DESCRIPTIONS[staff.position].title}` : "Your console"} />
      <section className="nf-panel nf-panel--card block p-card">
        {staff.position ? (
          <p className="nf-body">
            {JOB_DESCRIPTIONS[staff.position].summary}{" "}
            <Link href="/admin/handbook/position" className="font-semibold text-[var(--nf-content-link)] hover:underline">
              Read your full role description
            </Link>
            .
          </p>
        ) : null}
        <p className={staff.position ? "nf-body mt-inline" : "nf-body"}>
          Your access: {staff.scopes.map((s) => STAFF_SCOPE_LABEL[s]).join(", ")}. Every decision you make is written to
          the audit log with your name.
        </p>
        {staff.handbookAcknowledged ? (
          <ul className="nf-your-desks mt-block list-none p-0" data-testid="staff-home-desks">
            {staff.scopes.map((scope) => (
              <li key={scope}>
                <Link href={STAFF_DESK[scope]} className="nf-your-desks__desk">
                  <span className="nf-your-desks__name">{STAFF_SCOPE_LABEL[scope]}</span>
                  <span className="nf-your-desks__what">Open this desk</span>
                </Link>
              </li>
            ))}
            <li>
              <Link href="/admin/my-desk" className="nf-your-desks__desk">
                <span className="nf-your-desks__name">My desk</span>
                <span className="nf-your-desks__what">Your tasks, announcements and weekly report</span>
              </Link>
            </li>
            {staff.position && POSITION_GUIDE[staff.position] ? (
              <li>
                <Link href={`/admin/manual/${POSITION_GUIDE[staff.position]}`} className="nf-your-desks__desk">
                  <span className="nf-your-desks__name">How to do this job on the console</span>
                  <span className="nf-your-desks__what">The step by step guide written for your position</span>
                </Link>
              </li>
            ) : null}
          </ul>
        ) : (
          <p className="nf-body mt-block">
            <Link href="/admin/handbook" className="font-semibold text-[var(--nf-content-link)] hover:underline">
              Read the staff handbook
            </Link>{" "}
            first. Your desks unlock the moment you acknowledge it.
          </p>
        )}
      </section>
    </div>
  );
}

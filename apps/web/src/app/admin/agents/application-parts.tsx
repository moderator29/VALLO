import { type Dictionary } from "@vallo/i18n";
import { intlTag, type Locale } from "@vallo/i18n/core";
import type { ApplicationView } from "@/lib/admin/queries";
import type { AgentLadder } from "@/lib/admin/verification-queries";
import { VERIFICATION_ORDER } from "@/lib/trust/verification";
import { VerificationRungDecision } from "../_components/AdminActions";
import { fill, type AdminCommon, type AdminCopy } from "../_components/copy";
import type { AdminUi } from "../_components/ui";

/*
 * The pieces of an application's review that the applications desk and the
 * application's own review screen (`[id]/page.tsx`) share. Moved here from
 * `page.tsx` on 1 December 2026, when every application got its own screen.
 */

/**
 * Agent applications, with the whole six step form on the page.
 *
 * A reviewer should never have to open a second screen to make this decision,
 * so every step the applicant filled in is here: personal, identity, business,
 * documents, payout and the review step they agreed to. Approving creates their
 * agent profile, grants the agent role and tells them, all in one action.
 *
 * Approval is the beginning of the ladder rather than the end of it. An
 * approved application grows a verification block underneath it: four rungs in
 * a fixed order, each one a decision a named person recorded, with the tier
 * computed in the database from the rungs that actually passed. A reviewer can
 * only ever offer the next rung, because a tier you can reach by skipping a
 * step is a tier that means nothing.
 */
export function VerificationLadderPanel({
  ladder,
  copy,
  common,
  ui,
}: {
  ladder: AgentLadder;
  copy: AdminCopy["verification"];
  common: AdminCommon;
  ui: AdminUi;
}) {
  const tierNames = copy.tierName as Record<string, string>;

  return (
    <section className="mt-md" aria-label={copy.title}>
      <div className="flex flex-wrap items-center gap-xs">
        <h4 className="nf-overline text-[var(--nf-content-muted)]">
          {copy.title}
        </h4>
        <ui.StatusChip
          label={fill(copy.tierLine, {
            step: ladder.tier,
            name: tierNames[String(ladder.tier)] ?? "",
          })}
          tone={ladder.tier === 4 ? "brand" : ladder.tier === 0 ? "neutral" : "success"}
        />
      </div>

      <ol className="mt-xs space-y-xs">
        {VERIFICATION_ORDER.map((rung) => {
          const decision = ladder.rungs[rung.kind];
          // Only the rung immediately above the current tier can be passed. The
          // database enforces the same thing when it computes the tier; this is
          // so a reviewer is never offered a button that cannot help.
          const blocked = rung.step > ladder.tier + 1;

          return (
            <li key={rung.kind} className="nf-admin-plate p-sm">
              <div className="flex flex-wrap items-center gap-xs">
                <span className="nf-numeric text-[length:var(--nf-text-overline)] text-[var(--nf-content-muted)]">
                  {rung.step}
                </span>
                <span className="text-[length:var(--nf-text-body-sm)] font-semibold text-[var(--nf-content-primary)]">
                  {copy.rung[rung.kind]}
                </span>
                <ui.StatusChip
                  label={
                    decision
                      ? decision.status === "passed"
                        ? copy.passed
                        : copy.failed
                      : copy.undecided
                  }
                  tone={
                    decision
                      ? decision.status === "passed"
                        ? "success"
                        : "danger"
                      : "warning"
                  }
                />
              </div>

              <p className="mt-2xs text-[length:var(--nf-text-caption)] leading-relaxed text-[var(--nf-content-secondary)]">
                {rung.evidence}
              </p>

              {decision && (
                <p className="mt-2xs text-[length:var(--nf-text-overline)] text-[var(--nf-content-muted)]">
                  {fill(copy.decidedBy, {
                    who: decision.decidedByName ?? common.someone,
                    when: ui.when(decision.decidedAt),
                  })}
                  {decision.note ? ` ${decision.note}` : ""}
                </p>
              )}

              {blocked ? (
                <p className="mt-xs text-[length:var(--nf-text-overline)] text-[var(--nf-content-muted)]">
                  {copy.blockedBelow}
                </p>
              ) : (
                <VerificationRungDecision
                  agentId={ladder.agentId}
                  kind={rung.kind}
                  copy={copy}
                  common={common}
                />
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * The words for what the three registration forms asked, from the forms' own
 * dictionary entries, so the reviewer reads the answer exactly as the
 * applicant chose it ("I have none of these", "Three to five years").
 */
export type RegistrationWords = {
  holds: Dictionary["supply"]["register"]["owner"]["proof"]["docs"];
  bands: Dictionary["supply"]["register"]["agent"]["you"]["bands"];
  notDeclared: string;
  percent: Intl.NumberFormat;
};

export function registrationWords(t: Dictionary, locale: Locale): RegistrationWords {
  return {
    holds: t.supply.register.owner.proof.docs,
    bands: t.supply.register.agent.you.bands,
    notDeclared: t.supply.register.notDeclared,
    percent: new Intl.NumberFormat(intlTag[locale], { style: "percent", maximumFractionDigits: 2 }),
  };
}

/**
 * The firm form's answers, as the desk labels them. Staff facing, English
 * only, and kept beside the one section that draws them (22 November 2026).
 * The team is what the applicant NAMED: nobody on it is staff or checked.
 */
export const FIRM_WORDS = {
  office: "Office address",
  lasrera: "LASRERA number",
  route: "How they show they work there",
  routeLetter: "A signed letter from the principal (see the documents)",
  routePrincipal: "The principal confirms them by email",
  principalEmail: "Principal's email",
  team: "Colleagues they named",
  teamNone: "None named",
} as const;

/**
 * WHAT THEY REGISTERED AS, AND THE ANSWERS ONLY THAT FORM ASKS.
 *
 * Drawn only for the three registration forms (`supply_role` set). An
 * owner's ownership answer is the fact the owner form exists to collect, and
 * `none` is shown as the ordinary answer it is. An agent's fees are shown as
 * declared, and an undeclared fee reads "Not declared", never zero.
 */
export function RegistrationSection({
  application,
  copy,
  words,
  place,
  ui,
}: {
  application: ApplicationView;
  copy: AdminCopy["applications"];
  words: RegistrationWords;
  /**
   * The area, local government and state, named rather than coded. On an
   * owner's row those are where the PROPERTY is, so they are drawn here as
   * the property's and not under the owner's personal details (9 December
   * 2026, when the owner form began asking for a home address as well).
   */
  place: string;
  ui: AdminUi;
}) {
  const role = application.supplyRole;
  if (!role) return null;
  const f = copy.fields;
  const roleName = copy.roleNames[role as keyof typeof copy.roleNames] ?? role;
  const fee = (bps: number | null) => (bps === null ? words.notDeclared : words.percent.format(bps / 10_000));
  const holds = application.ownershipDocument
    ? (words.holds[application.ownershipDocument as keyof typeof words.holds] ?? application.ownershipDocument)
    : null;
  const band = application.yearsExperience
    ? (words.bands[application.yearsExperience as keyof typeof words.bands] ?? application.yearsExperience)
    : null;

  return (
    <ui.DetailSection title={copy.sections.registration}>
      <ui.DetailRow label={f.registeredAs} value={roleName} />
      {role === "owner" ? (
        <>
          <ui.DetailRow label={f.holds} value={holds} />
          <ui.DetailRow label={f.propertyLocation} value={place} />
        </>
      ) : null}
      {role === "agent" ? (
        <>
          <ui.DetailRow label={f.experience} value={band} />
          <ui.DetailRow label={f.agencyFee} value={fee(application.agencyFeeBps)} />
          <ui.DetailRow label={f.legalFee} value={fee(application.legalFeeBps)} />
        </>
      ) : null}
      {role === "firm" ? (
        <>
          <ui.DetailRow label={FIRM_WORDS.office} value={application.businessAddress} />
          <ui.DetailRow label={FIRM_WORDS.lasrera} value={application.lasreraNumber} />
          <ui.DetailRow
            label={FIRM_WORDS.route}
            value={
              application.associationProof === "letter"
                ? FIRM_WORDS.routeLetter
                : application.associationProof === "principal"
                  ? FIRM_WORDS.routePrincipal
                  : application.associationProof
            }
          />
          {application.associationProof === "principal" ? (
            <ui.DetailRow label={FIRM_WORDS.principalEmail} value={application.principalEmail} />
          ) : null}
          <ui.DetailRow
            label={FIRM_WORDS.team}
            value={
              application.firmTeam.length === 0
                ? FIRM_WORDS.teamNone
                : application.firmTeam.map((person) => (person.email ? `${person.name} (${person.email})` : person.name)).join(", ")
            }
          />
        </>
      ) : null}
    </ui.DetailSection>
  );
}

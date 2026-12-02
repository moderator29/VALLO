import "server-only";

import { resolveSession } from "../actions/session";
import { expectedKinds } from "../admin/application-documents";
import type { AgentApplicationStatus } from "./types";

/**
 * The caller's own agent application, read through their own RLS client.
 *
 * `/agents/status` used to render a fabricated application to anybody who
 * opened it: reference VL-AGT-00042, submitted 2026-05-24, status APPROVED,
 * from a seed object called "Demo Agent". A stranger who had never applied for
 * anything was shown an approved application with a reference number support
 * would then be asked about. That is DEAD_ENDS M10 and it breaks owner rules 13
 * and 22 on the same screen.
 *
 * `agent_applications_select_own` already says a person may read their own
 * application and nobody else's, so this file states no rule of its own: it
 * asks, and Postgres answers with the row or with nothing. Four states come
 * back and all four are designed, because "we could not tell" and "you have not
 * applied" are different answers and neither of them is "approved".
 */

export type ApplicationView = {
  /** The VL-AGT reference support asks for. */
  reference: string;
  status: AgentApplicationStatus;
  /** ISO timestamp, or null for an application still in draft. */
  submittedAt: string | null;
  /** ISO timestamp of the decision, or null while it is still open. */
  reviewedAt: string | null;
  /** What the reviewer wrote, when they wrote anything. */
  reviewNotes: string | null;
  /** `individual` or `business`: a business can be asked for its CAC papers. */
  type: "individual" | "business";
  /** Which registration form filed it (owner, agent, firm), or null for the older six step form. */
  supplyRole: string | null;
  /**
   * The documents the form asks for that are not on the application, as the
   * review screen counts them (`expectedKinds` in
   * `lib/admin/application-documents.ts`), so the reply offers those first.
   */
  missingDocuments: string[];
};

export type ApplicationStatusState =
  | { state: "unconfigured" }
  | { state: "signed-out" }
  /** Signed in, and no application exists for this account. */
  | { state: "none" }
  | { state: "found"; application: ApplicationView };

export async function readMyApplication(): Promise<ApplicationStatusState> {
  const session = await resolveSession();
  if (session.state === "unconfigured") return { state: "unconfigured" };
  if (session.state === "signed-out") return { state: "signed-out" };

  try {
    const { data, error } = await session.supabase
      .from("agent_applications")
      .select(
        "reference, status, submitted_at, reviewed_at, review_notes, type, supply_role, ownership_document, association_proof, agent_documents ( kind )",
      )
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    /* A read failure is not an absence. Saying "you have not applied" to
       somebody whose application we simply could not read would be the same
       kind of lie in the other direction, so it resolves to the unconfigured
       state, which promises nothing either way. */
    if (error) return { state: "unconfigured" };
    if (!data) return { state: "none" };

    return {
      state: "found",
      application: {
        reference: data.reference,
        status: data.status,
        submittedAt: data.submitted_at,
        reviewedAt: data.reviewed_at,
        reviewNotes: data.review_notes,
        type: data.type,
        supplyRole: data.supply_role,
        missingDocuments: missingKinds(data),
      },
    };
  } catch {
    return { state: "unconfigured" };
  }
}

/** What the form asks for and the application does not hold, by kind, in the form's order. */
function missingKinds(row: {
  type: string;
  supply_role: string | null;
  ownership_document: string | null;
  association_proof: string | null;
  agent_documents: { kind: string }[] | null;
}): string[] {
  const sent = new Set((row.agent_documents ?? []).map((doc) => doc.kind));
  return expectedKinds({
    supplyRole: row.supply_role,
    type: row.type,
    ownershipDocument: row.ownership_document,
    associationProof: row.association_proof,
  }).filter((kind) => !sent.has(kind));
}

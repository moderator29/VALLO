import { getDictionary, type Locale } from "@vallo/i18n";
import { getLocale } from "@/lib/locale";
import { listStates } from "@/lib/places/queries";
import { AgentRegisterForm } from "@/components/supply/AgentRegisterForm";

/**
 * The agent registration form, all four screens, for the shape proof.
 *
 * `/profile/setup/agent` sits behind the signed-in gate in `proxy.ts` and the
 * proof server has no session, so this renders the SAME component on the same
 * shell width and a script walks it. Never the proof of the writes.
 *
 * The states are the real read with the owner preview's four-state fixture as
 * the fallback, for the same reason that page gives: the sandbox cannot reach
 * Supabase, and screen two's pickers need rows to be walked.
 */
export const dynamic = "force-dynamic";

export default async function PreviewAgentForm({
  searchParams,
}: {
  searchParams: Promise<{ step?: string }>;
}) {
  const [{ step }, locale, states]: [
    { step?: string },
    Locale,
    Awaited<ReturnType<typeof listStates>>,
  ] = await Promise.all([searchParams, getLocale(), listStates()]);
  const t = getDictionary(locale);
  const rows =
    states.length > 0
      ? states
      : [
          { code: "LA", name: "Lagos" },
          { code: "FC", name: "Federal Capital Territory" },
          { code: "OY", name: "Oyo" },
          { code: "RI", name: "Rivers" },
        ];
  return (
    <div className="nf-shell py-section-tight">
      <AgentRegisterForm t={t} locale={locale} states={rows} startAt={Number(step ?? 0) || 0} />
    </div>
  );
}

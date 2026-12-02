"use client";

import { banner } from "@/lib/ui/toast";
import { useState } from "react";
import type { RespondCopy } from "./agent-copy";
import { Button } from "@/components/ui/Button";
import { TextArea } from "@/components/ui/Field";
import { TYPE } from "@/components/app/Screen";
import { UploadCard, newBatchId, type UploadState } from "@/components/supply/UploadCard";
import { respondToReview } from "@/lib/agent/application-respond";
import { RESPONSE_MAX_CHARS, responseSlots, type ResponseKind } from "@/lib/agent/application-respond-model";
import type { BrandIconName } from "@/design-system/icons/BrandIcon";
import { WorkspaceAcceptance } from "@/components/legal/WorkspaceAcceptance";
import { useSafeTransition } from "@/lib/ui/use-safe-transition";
import { tapFailedOffline } from "@/lib/offline/tap-failed";

/**
 * SUP-05: the way forward from "Needs more information".
 *
 * An answer in words, an identity document and a proof of address (each
 * optional, but not all of them empty), sent back to the reviewer in one step. The reviewer's note is shown above this on the status page, so the
 * question and the answer sit together.
 *
 * A BUSINESS ALSO GETS A SLOT FOR ITS REGISTRATION. The commonest thing a
 * reviewer asks a business for is the CAC certificate, and with only an
 * identity and an address slot the applicant could send it only mislabelled
 * as one of those, or not at all.
 *
 * ANY DOCUMENT THE REVIEW CAN ASK FOR HAS A SLOT (1 December 2026). The
 * review screen marks a missing selfie, an owner's proof of ownership or a
 * firm's letter from its principal, and the reply could send none of them:
 * an applicant asked for a selfie had nowhere to put one. Every kind the
 * review can mark missing is offered now (`responseSlots`), through the same
 * `UploadCard` and the same private bucket as registration, the selfie with
 * registration's own photo-only picker. What the review asked for (`asked`:
 * missing on the review screen, or named in the reviewer's note) is listed
 * first under its own heading. A file sent here is filed against the same
 * application, so the reviewer's red cross turns into the photo.
 */
export function RespondToReview({
  t,
  business = false,
  supplyRole = null,
  asked = [],
}: {
  t: RespondCopy;
  business?: boolean;
  /** Which registration form filed it: an owner is offered the proof of ownership, a firm its principal's letter. */
  supplyRole?: string | null;
  /** The kinds the review asked for, in the order to offer them. */
  asked?: readonly string[];
}) {
  const copy = t.agent.status.respond;
  const [batchId] = useState(newBatchId);
  const [answer, setAnswer] = useState("");
  const [files, setFiles] = useState<Partial<Record<ResponseKind, UploadState | null>>>({});
  const slots = responseSlots({ supplyRole, type: business ? "business" : "individual", asked });
  const askedSlots = slots.filter((slot) => slot.asked);
  const otherSlots = slots.filter((slot) => !slot.asked);
  const [sent, setSent] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptPay, setAcceptPay] = useState(false);
  const [askedTicks, setAskedTicks] = useState(false);
  const [pending, startTransition] = useSafeTransition();

  if (sent) {
    return (
      <p role="status" className={`nf-panel nf-panel--card p-md ${TYPE.body}`}>
        {copy.sent}
      </p>
    );
  }

  function send() {
    /* Ruling 6: the resubmission records the Terms, the Privacy Policy and
       the pay-on-Vallo statement, as the first submission did. */
    if (!acceptTerms || !acceptPay) {
      setAskedTicks(true);
      return;
    }
    const documents = slots.flatMap(({ kind }) => {
      const file = files[kind];
      return file ? [{ kind, path: file.path }] : [];
    });
    startTransition(async () => {
      try {
        const result = await respondToReview({ answer, documents, acceptTerms, acceptPayOnVallo: acceptPay });
        if (result.ok) setSent(true);
        else banner.error(result.error);
      } catch (error) {
        if (!tapFailedOffline(error)) throw error;
      }
    });
  }

  /* One upload slot. The selfie takes a photo only, as at registration
     (`AgentRegisterForm`); the rest take a photo or a PDF. A render helper,
     not a component, so a re-render never remounts a card mid-upload. */
  const uploadSlot = (kind: ResponseKind, isAsked: boolean) => {
    const spec = SLOT[kind];
    return (
      <UploadCard
        key={kind}
        t={t}
        object={spec.object}
        title={spec.title(copy)}
        body={isAsked ? copy.askedSlotBody : kind === "selfie" ? copy.attachSelfieBody : copy.attachBody}
        slot={`response-${kind}`}
        batchId={batchId}
        value={files[kind] ?? null}
        onChange={(next) => setFiles((current) => ({ ...current, [kind]: next }))}
        {...(spec.accept ? { accept: spec.accept } : {})}
      />
    );
  };

  return (
    <section aria-labelledby="respond-title" className="nf-panel nf-panel--card flex flex-col gap-md p-md sm:p-lg">
      <div>
        <h2 id="respond-title" className={TYPE.sectionTitle}>
          {copy.title}
        </h2>
        <p className={`mt-xs ${TYPE.body}`}>{copy.body}</p>
      </div>

      <TextArea
        label={copy.answerLabel}
        hint={copy.answerHint}
        value={answer}
        maxLength={RESPONSE_MAX_CHARS}
        onChange={(event) => setAnswer(event.target.value)}
        rows={5}
      />

      {askedSlots.length > 0 ? (
        <div className="flex flex-col gap-sm" data-testid="respond-asked">
          <div>
            <h3 className={TYPE.rowTitle}>{copy.askedTitle}</h3>
            <p className={`mt-inline-tight ${TYPE.rowMeta}`}>{copy.askedBody}</p>
          </div>
          {askedSlots.map((entry) => uploadSlot(entry.kind, true))}
        </div>
      ) : null}

      <div className="flex flex-col gap-sm" data-testid="respond-other">
        {askedSlots.length > 0 ? <h3 className={TYPE.rowTitle}>{copy.otherTitle}</h3> : null}
        {otherSlots.map((entry) => uploadSlot(entry.kind, false))}
      </div>

      <WorkspaceAcceptance
        copy={t.payChoice}
        terms={acceptTerms}
        pay={acceptPay}
        onTerms={setAcceptTerms}
        onPay={setAcceptPay}
        showError={askedTicks}
      />


      <Button variant="primary" size="lg" onClick={send} disabled={pending}>
        {pending ? copy.sending : copy.send}
      </Button>
    </section>
  );
}

type RespondWords = RespondCopy["agent"]["status"]["respond"];

/** How each kind's slot is drawn. The glass objects are the registration forms' own. */
const SLOT: Record<ResponseKind, { object: BrandIconName; title: (copy: RespondWords) => string; accept?: string }> = {
  identity: { object: "id-card-check", title: (copy) => copy.attachIdentityTitle },
  selfie: { object: "user-check", title: (copy) => copy.attachSelfieTitle, accept: "image/png,image/jpeg" },
  address: { object: "doc-shield", title: (copy) => copy.attachAddressTitle },
  business: { object: "doc-shield", title: (copy) => copy.attachBusinessTitle },
  ownership: { object: "doc-home", title: (copy) => copy.attachOwnershipTitle },
  association: { object: "doc-shield", title: (copy) => copy.attachAssociationTitle },
};

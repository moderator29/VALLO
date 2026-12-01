import { countOf } from "@vallo/i18n";
import { RemoteImage } from "@/components/ui/RemoteImage";
import type { BusinessQueueRow, BusinessReviewExtras } from "@/lib/admin/business-queries";
import { WEEK_FROM_MONDAY } from "@/lib/host/stays-setup";
import type { AdminUi } from "../../_components/ui";
import { PublishControl } from "../BusinessDecisions";
import { restaurantChecks } from "@/lib/admin/business-review";

/*
 * WHAT A GUEST WILL BOOK, AS THE REVIEWER SEES IT (1 December 2026).
 *
 * The third part of a host application's review screen. A stay: every
 * property with its photographs, its pin, and every room type with the
 * photographs of that room (`room_type_photos`), a room without any said so
 * in words. A restaurant: what stops it going live, its profile, its week and
 * its photographs. Photographs of a place are public (they are what guests
 * see), so they come from the public bucket like the property desk's; nothing
 * private is drawn here.
 */

function PhotoStrip({ photos, name, testId }: { photos: readonly string[]; name: string; testId?: string }) {
  return (
    <ul className="mt-inline flex max-w-full gap-inline overflow-x-auto pb-2xs" {...(testId ? { "data-testid": testId } : {})}>
      {photos.map((photo, index) => (
        <li key={photo} className="shrink-0">
          <RemoteImage
            src={photo}
            alt={index === 0 ? `${name}, the photograph guests see first` : `${name}, photograph ${index + 1}`}
            loading="lazy"
            width={128}
            height={96}
            sizes="128px"
            className="h-24 w-32 rounded-md border border-[var(--nf-border-subtle)] object-cover"
          />
        </li>
      ))}
    </ul>
  );
}

function NoPhotos({ what }: { what: string }) {
  return (
    <p className="nf-caption mt-inline-tight text-[var(--nf-status-rejected)]" data-testid="no-photos">
      No photographs of {what} yet.
    </p>
  );
}

/** Every property and every room, with their photographs. */
export function StaysOffer({
  row,
  extras,
  ui,
  publishable,
}: {
  row: BusinessQueueRow;
  extras: BusinessReviewExtras;
  ui: AdminUi;
  /** A property goes live only under an approved business, by somebody who is not its owner. */
  publishable: boolean;
}) {
  if (row.properties.length === 0) {
    return <p className="nf-body-sm text-[var(--nf-content-secondary)]">No property has been added to this application yet.</p>;
  }
  return (
    <div className="grid gap-sm" data-testid="business-stays">
      {row.properties.map((property) => {
        const rooms = extras.roomTypes.filter((room) => room.accommodationId === property.id);
        return (
          <section key={property.id} className="rounded-md border border-[var(--nf-border-subtle)] p-sm">
            <div className="flex flex-wrap items-center gap-inline">
              <h3 className="nf-body min-w-0 break-words font-semibold text-content">{property.name}</h3>
              <ui.StatusChip status={property.status} />
            </div>
            <p className="nf-caption mt-inline-tight">
              {property.hasPin ? "Pin set" : "No pin on the map"} · {countOf(property.photoCount, "photos")} ·{" "}
              {countOf(property.roomTypeCount, "roomTypes")} · {countOf(property.ratePlanCount, "ratePlans")}
            </p>
            {property.photos.length > 0 ? <PhotoStrip photos={property.photos} name={property.name} /> : <NoPhotos what="the property" />}

            <ul className="mt-sm grid gap-xs" data-testid="business-room-types">
              {rooms.map((room) => (
                <li key={room.id} className="border-t border-[var(--nf-brand-edge-soft)] pt-xs">
                  <p className="nf-body-sm break-words font-semibold text-content">{room.name}</p>
                  <p className="nf-caption">
                    {countOf(room.photos.length, "photos")} · {countOf(room.ratePlanCount, "ratePlans")}
                  </p>
                  {room.photos.length > 0 ? (
                    <PhotoStrip photos={room.photos} name={room.name} testId="admin-room-photos" />
                  ) : extras.roomPhotosRead ? (
                    <NoPhotos what="this room" />
                  ) : (
                    <p className="nf-caption mt-inline-tight">The room photographs could not be read just now.</p>
                  )}
                </li>
              ))}
              {rooms.length === 0 ? (
                <li className="nf-caption text-[var(--nf-status-rejected)]">No room type has been added to this property.</li>
              ) : null}
            </ul>

            {publishable && (property.status === "APPROVED" || property.status === "DRAFT") ? (
              <PublishControl target={{ kind: "property", accommodationId: property.id }} label={property.name} />
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

/** "18:00" from "18:00:00". */
const clock = (value: string) => value.slice(0, 5);

/** What stops it going live, then the profile, the week and the photographs. */
export function RestaurantOffer({
  row,
  extras,
  ui,
}: {
  row: BusinessQueueRow;
  extras: BusinessReviewExtras;
  ui: AdminUi;
}) {
  const checks = restaurantChecks(row);
  const profile = extras.restaurant;
  const yes = (value: boolean) => (value ? "Yes" : "No");
  return (
    <div data-testid="business-restaurant">
      <ui.DetailSection title="Before it can go live">
        <ul className="mt-inline">
          {checks.blocking.map((check) => (
            <ui.CheckRow key={check.label} label={check.label} pass={check.pass} detail={check.detail} />
          ))}
        </ul>
      </ui.DetailSection>
      <ui.DetailSection title="Worth chasing, but nothing waits on it">
        <ul className="mt-inline">
          {checks.thin.map((check) => (
            <ui.CheckRow key={check.label} label={check.label} pass={check.pass} detail={check.detail} />
          ))}
        </ul>
      </ui.DetailSection>

      <ui.DetailSection title="The restaurant profile">
        {profile ? (
          <>
            <ui.DetailRow label="Price band" value={profile.priceBand ? `Band ${profile.priceBand} of 4` : null} />
            <ui.DetailRow label="What they serve" value={profile.cuisines.length > 0 ? profile.cuisines.join(", ") : null} />
            <ui.DetailRow label="Dress code" value={profile.dressCode} />
            <ui.DetailRow label="Menu" value={profile.menuUrl} />
            <ui.DetailRow label="Parking" value={yes(profile.parking)} />
            <ui.DetailRow label="Outdoor seating" value={yes(profile.outdoor)} />
            <ui.DetailRow label="Power backup" value={yes(profile.powerBackup)} />
          </>
        ) : (
          <p className="nf-caption">No restaurant profile has been filled in.</p>
        )}
      </ui.DetailSection>

      <ui.DetailSection title="Their week">
        {extras.windows.length === 0 ? (
          <p className="nf-caption text-[var(--nf-status-rejected)]">No service window. No table can be booked.</p>
        ) : (
          <ul className="grid gap-2xs" data-testid="business-windows">
            {WEEK_FROM_MONDAY.flatMap((day) =>
              extras.windows
                .filter((window) => window.weekday === day.weekday)
                .map((window) => (
                  <li key={`${day.weekday}-${window.opens}`} className="nf-caption">
                    <span className="font-semibold text-content">{day.label}</span>: {clock(window.opens)} to {clock(window.closes)}, last
                    seating {clock(window.lastSeating)}, {countOf(window.covers, "guests")}
                  </li>
                )),
            )}
          </ul>
        )}
      </ui.DetailSection>

      <ui.DetailSection title="Photographs of the restaurant">
        {extras.photos.length > 0 ? <PhotoStrip photos={extras.photos} name={row.name} /> : <NoPhotos what="the restaurant" />}
      </ui.DetailSection>
    </div>
  );
}

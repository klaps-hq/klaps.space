"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import {
  IMovieScreening,
  IMovieScreeningsPayload,
} from "@/interfaces/IScreenings";
import CityField from "@/app/(home)/_components/screenings/city-field";
import AddToCalendarButton from "@/components/common/add-to-calendar-button";
import ShareButton from "@/components/common/share-button";
import SpecialBadge from "@/components/common/special-badge";
import { usePreferredCity } from "@/contexts/city-context";
import { useNow } from "@/hooks/use-now";
import { dropPastScreenings } from "@/lib/screening-filters";
import {
  fromMovieScreeningsPayload,
  groupScreeningsByCinema,
} from "@/lib/screenings";
import { SITE_URL } from "@/lib/site-config";
import { isChainCinema } from "@/lib/cinema-chains";
import { cinemaGenitive, cinemaLocative } from "@/lib/cinema-name";
import UncrawledLink from "@/components/common/uncrawled-link";
import TrackedCinemaLink from "@/components/common/tracked-cinema-link";
import { formatDateLabel, cn, WARSAW_TZ } from "@/lib/utils";
import { wallTimeToInstant } from "@/lib/warsaw-time";
import { screeningAnchorId } from "@/lib/screening-anchor";
import { voivodeshipLocative } from "@/lib/voivodeships";

interface MovieScreeningsProps {
  payload: IMovieScreeningsPayload;
  movieTitle: string;
  movieSlug: string;
  movieDuration: number | null;
  // Outbound cinema URLs keyed by cinema slug (see getCinemaOutboundUrls).
  cinemaUrls?: Record<string, string>;
  // Label carried by every screening of the film, already shown once in
  // the section header, so rows do not repeat it.
  sharedSpecial?: string | null;
}

interface ScreeningTimeProps {
  screening: IMovieScreening;
  // Shown under the date when the row's screenings differ in their mark;
  // a mark shared by the whole row is shown once, next to the cinema.
  showSpecial: boolean;
}

const formatFullDateLabel = (dateStr: string): string => {
  const base = formatDateLabel(dateStr);
  if (base === "Dziś" || base === "Jutro") {
    const date = new Date(dateStr).toLocaleDateString("pl-PL", {
      day: "2-digit",
      month: "2-digit",
      timeZone: WARSAW_TZ,
    });
    return `${base} · ${date}`;
  }
  return base;
};

const formatShortDate = (dateStr: string): string =>
  new Date(dateStr).toLocaleDateString("pl-PL", {
    day: "2-digit",
    month: "2-digit",
    timeZone: WARSAW_TZ,
  });

// We do not sell tickets or broker reservations, so the time is plain
// text and never links out to a booking page. The id is the fragment of
// the screening's ScreeningEvent url, so that url points at this chip.
const ScreeningTime: React.FC<ScreeningTimeProps> = ({
  screening,
  showSpecial,
}) => {
  return (
    <span
      id={screeningAnchorId(screening.cinema.slug, screening.dateTime)}
      className="flex flex-col items-center gap-1.5 cursor-default scroll-mt-28"
    >
      <span className="text-2xl md:text-3xl font-semibold tabular-nums -tracking-[0.01em] text-white/80">
        {screening.time}
      </span>
      <span className="text-[10px] uppercase tracking-[0.2em] tabular-nums text-white/50">
        {formatShortDate(screening.date)}
      </span>
      {showSpecial && screening.special && (
        <span className="max-w-[14ch] text-center text-[9px] uppercase tracking-[0.18em] text-white/80">
          {screening.special}
        </span>
      )}
    </span>
  );
};

interface CinemaRowProps {
  screenings: IMovieScreening[];
  movieTitle: string;
  movieSlug: string;
  movieDuration: number | null;
  activeDate: string;
  cinemaUrl: string | undefined;
  sharedSpecial: string | null;
}

interface CinemaSiteActionProps {
  href: string;
  cinemaSlug: string;
  cinemaName: string;
  movieSlug: string;
  movieTitle: string;
  className: string;
}

// Secondary click-out next to the hour chips (which stay plain text). The
// conversion of the whole guide: the visitor checks the screening, and books
// it, on the cinema's own site.
const CinemaSiteAction: React.FC<CinemaSiteActionProps> = ({
  href,
  cinemaSlug,
  cinemaName,
  movieSlug,
  movieTitle,
  className,
}) => (
  <TrackedCinemaLink
    href={href}
    cinemaSlug={cinemaSlug}
    movieSlug={movieSlug}
    placement="movie_screening"
    aria-label={`Sprawdź seans filmu ${movieTitle} na stronie ${cinemaGenitive(cinemaName)} (otwiera się w nowej karcie)`}
    className={cn("group", className)}
  >
    Na stronie kina
    <ArrowUpRight
      aria-hidden="true"
      className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
    />
  </TrackedCinemaLink>
);

// Weekday + numeric date for the share message, e.g. "czw., 12.06".
const formatShareDate = (dateStr: string): string =>
  new Date(dateStr).toLocaleDateString("pl-PL", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    timeZone: WARSAW_TZ,
  });

const CinemaRow: React.FC<CinemaRowProps> = ({
  screenings,
  movieTitle,
  movieSlug,
  movieDuration,
  activeDate,
  cinemaUrl,
  sharedSpecial,
}) => {
  const first = screenings[0];
  if (!first) return null;

  const sorted = [...screenings].sort((a, b) =>
    a.dateTime.localeCompare(b.dateTime),
  );

  // One mark for the whole row when every screening carries the same one
  // (a re-release), unless the header already shows it for the whole film;
  // otherwise each hour chip shows its own.
  const specials = new Set(sorted.map((s) => s.special ?? null));
  const uniform = specials.size === 1 ? (sorted[0].special ?? null) : null;
  const rowSpecial = uniform === sharedSpecial ? null : uniform;

  // Deep link back to this exact view: the ?city/?date params preselect
  // the sharer's city and date, #seanse scrolls to the screenings section.
  const shareParams = new URLSearchParams({
    city: String(first.cinema.city.id),
    date: activeDate,
  });
  const shareUrl = `${SITE_URL}/filmy/${movieSlug}?${shareParams.toString()}#seanse`;
  const shareTimes = sorted.map((s) => s.time).join(", ");
  const shareText = `${movieTitle} - ${first.cinema.name}, ${first.cinema.city.name}, ${formatShareDate(activeDate)}, godz. ${shareTimes}`;

  const movieUrl = `${SITE_URL}/filmy/${movieSlug}`;
  const calendarOptions = sorted.map((screening) => ({
    label: `${screening.time} · ${formatShortDate(screening.date)}`,
    // Calendar exports need a real instant; the API's dateTime is Warsaw
    // wall time with a misleading "Z" and would land 1-2 h late as UTC.
    start: wallTimeToInstant(screening.dateTime).toISOString(),
    uid: `screening-${screening.id}@klaps.space`,
    fileName: `${movieSlug}-${screening.date}-${screening.time.replace(":", "")}.ics`,
    description: [
      `Seans filmu „${movieTitle}” w ${cinemaLocative(first.cinema.name)}, ${first.cinema.city.name}.`,
      `Szczegóły: ${movieUrl}`,
    ].join("\n"),
  }));

  return (
    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 md:gap-8 py-5 md:py-6">
      <div className="flex flex-col gap-1 min-w-0">
        {/* Chain venue pages are noindex, so their rows navigate without a
            crawlable href (a Halloween re-release put 31 multiplex links
            on one film page; content audit #5). */}
        {isChainCinema(first.cinema.name) ? (
          <UncrawledLink
            basePath="/kina"
            slug={first.cinema.slug}
            className="w-fit cursor-pointer text-xl md:text-2xl lg:text-3xl font-medium uppercase -tracking-[0.01em] leading-tight text-white hover:text-white/70 transition-colors"
          >
            {first.cinema.name}
          </UncrawledLink>
        ) : (
          <Link
            href={`/kina/${first.cinema.slug}`}
            className="w-fit text-xl md:text-2xl lg:text-3xl font-medium uppercase -tracking-[0.01em] leading-tight text-white hover:text-white/70 transition-colors"
          >
            {first.cinema.name}
          </Link>
        )}
        <span className="text-[10px] md:text-xs uppercase tracking-[0.2em] text-white/50">
          {/* py/-my widen the ~12px text to a usable tap target. */}
          <Link
            href={`/miasta/${first.cinema.city.slug}`}
            className="inline-block py-2.5 -my-2.5 hover:text-white underline-offset-4 hover:underline transition-colors"
          >
            {first.cinema.city.name}
          </Link>
          {first.cinema.street ? ` · ${first.cinema.street}` : ""}
          {isChainCinema(first.cinema.name) ? " · kino sieciowe" : ""}
        </span>
        {rowSpecial && <SpecialBadge label={rowSpecial} className="mt-2" />}
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 md:justify-end md:gap-x-7 shrink-0">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 md:justify-end">
          {sorted.map((screening) => (
            <ScreeningTime
              key={screening.id}
              screening={screening}
              showSpecial={uniform === null}
            />
          ))}
        </div>
        {/* Desktop: quiet icon actions behind a divider. */}
        <div className="hidden md:flex items-center gap-5 self-stretch border-l border-white/10 pl-7">
          {cinemaUrl && (
            <CinemaSiteAction
              href={cinemaUrl}
              cinemaSlug={first.cinema.slug}
              cinemaName={first.cinema.name}
              movieSlug={movieSlug}
              movieTitle={movieTitle}
              className="inline-flex items-center gap-1.5 whitespace-nowrap text-[10px] uppercase tracking-[0.2em] text-white/70 hover:text-white border-b border-white/20 hover:border-white/60 pb-0.5 transition-colors"
            />
          )}
          <AddToCalendarButton
            title={`${movieTitle} - ${first.cinema.name}`}
            durationMinutes={movieDuration}
            location={[
              first.cinema.name,
              first.cinema.street,
              first.cinema.city.name,
            ]
              .filter(Boolean)
              .join(", ")}
            url={movieUrl}
            options={calendarOptions}
          />
          <ShareButton
            variant="compact"
            title={`${movieTitle} - ${first.cinema.name}`}
            text={shareText}
            url={shareUrl}
          />
        </div>
        {/* Mobile: right-aligned column of labeled buttons with tall touch targets. */}
        <div className="flex md:hidden flex-col items-start gap-y-2 ml-auto">
          {cinemaUrl && (
            // Same flat labeled style and 44px target as the other mobile
            // actions, listed first as the primary one.
            <CinemaSiteAction
              href={cinemaUrl}
              cinemaSlug={first.cinema.slug}
              cinemaName={first.cinema.name}
              movieSlug={movieSlug}
              movieTitle={movieTitle}
              className="inline-flex items-center min-h-11 gap-2 py-2 text-[10px] uppercase tracking-[0.2em] text-white hover:text-white/70 transition-colors"
            />
          )}
          <AddToCalendarButton
            variant="labeled"
            title={`${movieTitle} - ${first.cinema.name}`}
            durationMinutes={movieDuration}
            location={[
              first.cinema.name,
              first.cinema.street,
              first.cinema.city.name,
            ]
              .filter(Boolean)
              .join(", ")}
            url={movieUrl}
            options={calendarOptions}
          />
          <ShareButton
            variant="labeled"
            title={`${movieTitle} - ${first.cinema.name}`}
            text={shareText}
            url={shareUrl}
          />
        </div>
      </div>
    </div>
  );
};

const MovieScreenings: React.FC<MovieScreeningsProps> = ({
  payload,
  movieTitle,
  movieSlug,
  movieDuration,
  cinemaUrls,
  sharedSpecial = null,
}) => {
  const { cityId, voivodeship, locationLabel, isHydrated, cities } =
    usePreferredCity();
  const now = useNow();
  const screenings = useMemo(
    () => fromMovieScreeningsPayload(payload),
    [payload],
  );

  // The page is cached (ISR), so its list can include showtimes that have
  // started since; drop them once the client clock is known.
  const upcomingScreenings = useMemo(
    () => (now === null ? screenings : dropPastScreenings(screenings, now)),
    [screenings, now],
  );

  // Resolve voivodeship from the canonical cities list (the same source
  // the city select is built from) keyed by city id, rather than the
  // screening payload's city.voivodeship - that field is not guaranteed
  // to be populated on the per-movie screenings endpoint, which would
  // wrongly empty the list for a voivodeship that does have showtimes.
  const voivodeshipByCityId = useMemo(() => {
    const map = new Map<number, string | null>();
    for (const city of cities) {
      map.set(city.id, city.voivodeship);
    }
    return map;
  }, [cities]);

  // The page is statically cached with the nationwide list, so the
  // preferred-location filter is applied here after hydration.
  const locationScreenings = useMemo(() => {
    if (!isHydrated || (cityId === null && voivodeship === null)) {
      return upcomingScreenings;
    }
    if (cityId !== null) {
      return upcomingScreenings.filter((s) => s.cinema.city.id === cityId);
    }
    return upcomingScreenings.filter(
      (s) => voivodeshipByCityId.get(s.cinema.city.id) === voivodeship,
    );
  }, [
    upcomingScreenings,
    cityId,
    voivodeship,
    isHydrated,
    voivodeshipByCityId,
  ]);

  // The stored location is a soft preference here: visitors often arrive
  // from a cinema, city or search result elsewhere in the country, and an
  // empty "no screenings" list would contradict the listing they just
  // clicked. With nothing in their area, show every city with a notice.
  const locationEmpty =
    upcomingScreenings.length > 0 && locationScreenings.length === 0;
  const visibleScreenings = locationEmpty
    ? upcomingScreenings
    : locationScreenings;

  const availableDates = [
    ...new Set(visibleScreenings.map((s) => s.date)),
  ].sort();
  const [selectedDate, setSelectedDate] = useState<string | null>(
    () => availableDates[0] ?? null,
  );

  // Shared screening links carry ?date= - preselect that day when it
  // still has showtimes. Read from window (not useSearchParams) to keep
  // the statically cached page free of a Suspense boundary.
  // A #seans-... fragment (the ScreeningEvent url) selects that
  // screening's day as well, since only one day is rendered at a time.
  const [pendingAnchor, setPendingAnchor] = useState<string | null>(null);
  useEffect(() => {
    const dateParam = new URLSearchParams(window.location.search).get("date");
    if (dateParam && screenings.some((s) => s.date === dateParam)) {
      setSelectedDate(dateParam);
    }
    const hash = decodeURIComponent(window.location.hash.slice(1));
    const target = hash.startsWith("seans-")
      ? screenings.find(
          (s) => screeningAnchorId(s.cinema.slug, s.dateTime) === hash,
        )
      : undefined;
    if (target) {
      setSelectedDate(target.date);
      setPendingAnchor(hash);
    }
    // Run once on mount - the param does not change without navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Scroll once the selected day has rendered the target chip. Runs after
  // the date switch commits, so the element is in the DOM by then.
  useEffect(() => {
    if (!pendingAnchor) return;
    document
      .getElementById(pendingAnchor)
      ?.scrollIntoView({ block: "center" });
    setPendingAnchor(null);
  }, [pendingAnchor, selectedDate]);

  if (upcomingScreenings.length === 0) {
    return (
      <div className="flex flex-col items-center text-center gap-8 py-8 md:py-12">
        <div className="flex flex-col items-center gap-3 md:gap-4">
          <p className="text-2xl md:text-3xl lg:text-4xl font-medium -tracking-[0.02em] leading-tight text-white max-w-[24ch]">
            Brak nadchodzących seansów tego filmu.
          </p>
          <p className="text-sm md:text-base text-white/50 leading-relaxed max-w-[52ch]">
            Repertuar aktualizujemy regularnie, zajrzyj ponownie za kilka dni
            albo sprawdź, co innego jest w&nbsp;repertuarze.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
          <Link
            href="/seanse"
            className="group inline-flex items-center gap-2.5 text-[11px] md:text-xs uppercase tracking-[0.25em] text-white"
          >
            <span className="underline underline-offset-4 decoration-white/30 group-hover:decoration-white transition-colors">
              Pełny repertuar
            </span>
            <ArrowRight
              aria-hidden="true"
              className="size-3.5 shrink-0 transition-transform group-hover:translate-x-1"
            />
          </Link>
          <Link
            href="/kina"
            className="group inline-flex items-center gap-2.5 text-[11px] md:text-xs uppercase tracking-[0.25em] text-white/70 hover:text-white transition-colors"
          >
            <span className="underline underline-offset-4 decoration-white/20 group-hover:decoration-white transition-colors">
              Kina studyjne
            </span>
            <ArrowRight
              aria-hidden="true"
              className="size-3.5 shrink-0 transition-transform group-hover:translate-x-1"
            />
          </Link>
        </div>
      </div>
    );
  }

  // Always exactly one selected date; if the selected one disappeared
  // (e.g. after a city change), fall back to the earliest available.
  const activeDate =
    selectedDate && availableDates.includes(selectedDate)
      ? selectedDate
      : availableDates[0];

  const groups = groupScreeningsByCinema(
    visibleScreenings.filter((s) => s.date === activeDate),
  );

  return (
    <div className="flex flex-col">
      <div className="flex flex-col md:flex-row md:flex-wrap md:items-center gap-4 md:gap-x-6 md:gap-y-3 pb-5 border-b border-white/10">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          {availableDates.map((date) => {
            const active = activeDate === date;
            return (
              <button
                key={date}
                type="button"
                onClick={() => setSelectedDate(date)}
                className={cn(
                  // The before: overlay widens the ~22px tab to a 44px tap
                  // target without moving the underline or the layout.
                  "relative before:absolute before:-inset-x-2 before:-inset-y-3 before:content-['']",
                  "shrink-0 pb-1 text-[11px] uppercase tracking-wider border-b transition-colors whitespace-nowrap",
                  active
                    ? "text-white border-white"
                    : "text-white/55 border-transparent hover:text-white hover:border-white/40",
                )}
              >
                {formatFullDateLabel(date)}
              </button>
            );
          })}
        </div>
        <div className="md:ml-auto">
          <CityField className="w-full md:w-auto" />
        </div>
      </div>

      {locationEmpty && (
        <p className="pt-5 text-[11px] uppercase tracking-wider text-white/50">
          {voivodeship !== null
            ? `Brak seansów w województwie ${voivodeshipLocative(voivodeship)}. `
            : `Brak seansów w mieście ${locationLabel}. `}
          Pokazujemy wszystkie miasta.
        </p>
      )}

      <ul className="divide-y divide-white/10">
        {groups.map((cinemaScreenings) => (
          <li key={cinemaScreenings[0].cinema.id}>
            <CinemaRow
              screenings={cinemaScreenings}
              movieTitle={movieTitle}
              movieSlug={movieSlug}
              movieDuration={movieDuration}
              activeDate={activeDate}
              cinemaUrl={cinemaUrls?.[cinemaScreenings[0].cinema.slug]}
              sharedSpecial={sharedSpecial}
            />
          </li>
        ))}
      </ul>
    </div>
  );
};

export default MovieScreenings;

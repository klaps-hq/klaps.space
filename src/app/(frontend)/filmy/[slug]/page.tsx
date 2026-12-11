import { Metadata } from "next";
import { getMoviePageData, getMovieBySlug } from "@/lib/movies";
import {
  getMovieScreenings,
  getRecentVenues,
  getScreenings,
  toMovieScreeningsPayload,
} from "@/lib/screenings";
import { getIndexableSlugs } from "@/lib/sitemap-entries";
import { hasIndependentUpcoming, isMovieIndexable } from "@/lib/indexability";
import { getCinemaOutboundUrls } from "@/lib/cinemas";
import { SITE_URL } from "@/lib/site-config";
import {
  BASE_OPEN_GRAPH,
  NOINDEX_FOLLOW,
  clampExcerpt,
  clampText,
  moviePageTitle,
  pluralPl,
} from "@/lib/seo";

// Google truncates snippets past roughly 160 chars; 155 leaves a margin.
const MAX_DESCRIPTION_LENGTH = 155;
import Footer from "@/app/(home)/_components/footer";
import SiteHeader from "@/components/common/site-header";
import Breadcrumbs from "@/components/ui/breadcrumbs";
import MovieHero from "./_components/movie-hero";
import MovieAbout from "./_components/movie-about";
import MovieScreenings from "./_components/movie-screenings";
import MovieScreeningCities, {
  buildMovieScreeningContext,
} from "./_components/movie-screening-cities";
import MovieRecentVenues from "./_components/movie-recent-venues";
import RelatedMovies from "./_components/related-movies";
import { pickRelatedMovies } from "@/lib/related-movies";
import { getProgrammeProfile } from "@/lib/programme-profile";
import ContentSection from "@/components/common/content-section";
import SpecialBadge from "@/components/common/special-badge";
import {
  screeningSpecialLabel,
  sharedScreeningDistributor,
} from "@/lib/screening-special";
import MovieDistributor from "./_components/movie-distributor";
import ProgrammeProfile from "@/components/common/programme-profile";

// ISR: cached HTML revalidated every 5 minutes. Reading cookies or
// searchParams here would force per-request rendering - the preferred-city
// filter lives client-side in MovieScreenings instead.
export const revalidate = 300;

interface MoviePageProps {
  params: Promise<{ slug: string }>;
}

// Prebuild the indexable movie pages (those with upcoming screenings)
// so bots never hit a cold render. Movies without screenings still
// render on demand (dynamicParams defaults to true).
export const generateStaticParams = async (): Promise<{ slug: string }[]> => {
  try {
    const groups = await getScreenings();
    return groups.map((group) => ({ slug: group.movie.slug }));
  } catch {
    return [];
  }
};

export const generateMetadata = async ({
  params,
}: MoviePageProps): Promise<Metadata> => {
  const { slug } = await params;
  const movie = await getMovieBySlug(slug);

  // null means the call failed, which must never read as "no screenings"
  // (that would noindex the page for the ISR window).
  const upcoming = await getMovieScreenings({
    movieId: movie.id.toString(),
  }).catch(() => null);
  const screenings = upcoming ?? [];
  const screeningsCount = screenings.length;
  // Only needed while no independent cinema has the film coming up (the
  // indexability rule then falls back to the 90-day window); [] on failure.
  const recentVenues =
    upcoming && !hasIndependentUpcoming(upcoming)
      ? await getRecentVenues(movie.id)
      : [];

  const genreNames = movie.genres.map((g) => g.name).join(", ");
  const directorNames = movie.directors?.map((d) => d.name).join(", ");
  // Top-billed cast keeps description-less movies from sharing one
  // near-identical fallback snippet.
  const actorNames = movie.actors
    ?.slice(0, 2)
    .map((a) => a.name)
    .join(", ");

  // Real screening counts and city names in the description improve SERP
  // CTR and uniqueness. Cities stay in the nominative inside parentheses
  // (no preposition, so no declension needed).
  // "m.in." only when the list is actually cut: "Ostatnio w 1 kinie (m.in.
  // Wrocław)" promised more than there was.
  const cityList = (names: string[]): string => {
    const unique = [...new Set(names)];
    const shown = unique.slice(0, 2).join(", ");
    return unique.length > 2 ? `m.in. ${shown}` : shown;
  };
  const cityNames = screenings.map((s) => s.cinema.city.name);
  const citiesPart = cityNames.length > 0 ? ` (${cityList(cityNames)})` : "";
  const recentSuffix = `Ostatnio w ${recentVenues.length} ${pluralPl(recentVenues.length, "kinie", "kinach", "kinach")} (${cityList(recentVenues.map((v) => v.cinema.city.name))}). Sprawdź, kiedy wróci.`;
  const screeningsSuffix =
    screeningsCount > 0
      ? `Sprawdź ${screeningsCount} ${pluralPl(screeningsCount, "seans", "seanse", "seansów")} w kinach${citiesPart} - daty i godziny.`
      : recentVenues.length > 0
        ? recentSuffix
        : "Sprawdź, gdzie i kiedy grają ten film w kinach.";

  const metaLine = [
    genreNames,
    directorNames && `reż. ${directorNames}`,
    actorNames && `wyst. ${actorNames}`,
  ]
    .filter(Boolean)
    .join(", ");
  const fallbackDescription = `${movie.title} (${movie.productionYear})${metaLine ? ` - ${metaLine}` : ""}. ${screeningsSuffix}`;

  // Budget the excerpt against the suffix instead of a fixed 120 chars:
  // the suffix carries the unique part (counts, cities), so it is the half
  // worth keeping whole, and the pair has to land under the SERP snippet
  // limit or Google truncates it mid-sentence.
  const excerptBudget = MAX_DESCRIPTION_LENGTH - screeningsSuffix.length - 1;
  // Whole sentences when one fits, so the synopsis does not stop mid-thought.
  const excerpt =
    movie.description && excerptBudget > 40
      ? clampExcerpt(movie.description, excerptBudget)
      : null;

  const description = clampText(
    excerpt ? `${excerpt} ${screeningsSuffix}` : fallbackDescription,
    MAX_DESCRIPTION_LENGTH
  );

  // A failed lookup (null) keeps the default wording.
  const title = moviePageTitle(
    movie.title,
    movie.productionYear,
    upcoming === null || upcoming.length > 0
  );
  const url = `${SITE_URL}/filmy/${movie.slug}`;

  // Movies with neither upcoming nor recent screenings in an independent
  // cinema are thin TMDB duplicates or multiplex-only reissues - keep them
  // out of the index. Recent ones stay indexed: classics play in runs, and
  // dropping the page between runs made it fall out of the index and come
  // back (the "Ostatnio w kinach" list is their page-specific content). The
  // rule is shared with the film sitemap and the hubs, see isMovieIndexable.
  // Query-param duplicates are handled by the canonical URL alone.
  const noindex =
    upcoming !== null && !isMovieIndexable({ upcoming, recentVenues });

  return {
    title,
    description,
    // Self-canonical on noindex pages too, instead of inheriting a parent's.
    alternates: { canonical: url },
    ...(noindex ? NOINDEX_FOLLOW : {}),
    openGraph: {
      ...BASE_OPEN_GRAPH,
      type: "video.movie",
      url,
      title: `${movie.title} - seanse w kinach`,
      description,
    },
    twitter: {
      card: "summary_large_image",
      title: `${movie.title} - seanse w kinach`,
      description,
    },
  };
};

const MoviePage = async ({ params }: MoviePageProps) => {
  const { slug } = await params;
  const { movie, screenings } = await getMoviePageData(slug);
  const [recentVenues, indexable] =
    screenings.length === 0
      ? await Promise.all([getRecentVenues(movie.id), getIndexableSlugs()])
      : [[], null];
  // Screening history of this film across Polish cinemas: data no catalogue
  // site has, so it is the film page's own content next to the TMDB facts.
  // Cinema sites for the "na stronie kina" action on each screening row.
  const [profile, profileIndexable, cinemaUrls] = await Promise.all([
    getProgrammeProfile({ movieSlug: movie.slug }),
    indexable ?? getIndexableSlugs(),
    getCinemaOutboundUrls(screenings.map((s) => s.cinema.slug)),
  ]);
  // Instant blurred preview baked into the cached HTML while the full-size
  // backdrop streams in; precomputed by the scraper, served by the API.
  const backdropBlurDataUrl = movie.backdropBlurDataUrl ?? null;
  // The screenings list is a client island; it gets each venue once instead
  // of a full cinema record on every showtime.
  const screeningsPayload = toMovieScreeningsPayload(screenings);
  // A mark carried by every screening (a distributor's re-release, KLA-81)
  // is shown once under the heading instead of on every cinema row.
  const specialLabels = new Set(screenings.map(screeningSpecialLabel));
  const sharedSpecial =
    specialLabels.size === 1 ? ([...specialLabels][0] ?? null) : null;
  const distributor = sharedScreeningDistributor(screenings);

  // Internal linking: up to 6 similar movies, taken from the screenings feed
  // rather than the catalogue. Catalogue picks were mostly movies without
  // screenings, i.e. noindex pages, so this block fed crawlers an endless
  // chain of pages Google will not index. Movies that are screening are the
  // indexable ones, and the more useful pick. See pickRelatedMovies for how
  // they are ranked.
  const relatedMovies =
    movie.genres.length > 0
      ? pickRelatedMovies(
          movie,
          new Set(screenings.map((s) => s.cinema.city.name)),
          await getScreenings()
        )
      : [];

  return (
    <main className="bg-black min-h-screen text-white">
      <SiteHeader />

      <div className="-mt-20">
        <MovieHero movie={movie} backdropBlurDataUrl={backdropBlurDataUrl} />
      </div>

      <div className="px-6 md:px-12 lg:px-16 py-5 md:py-6">
        <Breadcrumbs
          items={[
            { name: "Seanse", href: "/seanse" },
            { name: movie.title, href: `/filmy/${movie.slug}` },
          ]}
        />
      </div>

      {/* The id anchors #seanse deep links from shared screenings. */}
      <section
        id="seanse"
        className="border-t border-white/10 px-6 md:px-12 lg:px-16 pt-12 md:pt-16 pb-14 md:pb-20 scroll-mt-20"
      >
        {screenings.length === 0 ? (
          <MovieScreenings
            payload={screeningsPayload}
            movieTitle={movie.title}
            movieSlug={movie.slug}
            movieDuration={movie.duration}
            cinemaUrls={cinemaUrls}
          />
        ) : (
          // The list is the core of the page and gets the full width. No
          // separate "next screening" block: it only repeated the list's
          // first row.
          <div className="flex flex-col gap-10 md:gap-12">
            <div className="flex flex-col gap-5">
              {/* The shared mark sits beside the heading, like a tag on the
                  whole list, rather than between heading and lead. */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <h2 className="text-3xl md:text-4xl lg:text-5xl font-medium uppercase -tracking-[0.02em] leading-[1] text-white">
                  Seanse
                </h2>
                {sharedSpecial && (
                  <SpecialBadge
                    label={sharedSpecial}
                    className="px-3 py-2 text-[11px] md:text-xs tracking-[0.22em]"
                  />
                )}
                {distributor && <MovieDistributor distributor={distributor} />}
              </div>
              <p className="max-w-[60ch] text-sm md:text-base text-white/65 leading-relaxed">
                {buildMovieScreeningContext(
                  movie.title,
                  movie.productionYear,
                  screenings
                )}
              </p>
            </div>
            <div className="flex flex-col gap-6">
              <MovieScreenings
                payload={screeningsPayload}
                movieTitle={movie.title}
                movieSlug={movie.slug}
                movieDuration={movie.duration}
                cinemaUrls={cinemaUrls}
                sharedSpecial={sharedSpecial}
              />
              <MovieScreeningCities screenings={screenings} />
            </div>
          </div>
        )}
      </section>

      <MovieRecentVenues
        movieTitle={movie.title}
        venues={recentVenues}
        indexableCinemas={indexable?.cinemas ?? null}
      />

      <ProgrammeProfile
        heading={<>{movie.title} w&nbsp;polskich kinach</>}
        profile={profile}
        subject={{ kind: "movie" }}
        indexable={profileIndexable}
      />

      <ContentSection heading="O filmie">
        <MovieAbout
          movie={movie}
          indexableDirectors={profileIndexable?.directors ?? null}
        />
      </ContentSection>

      {relatedMovies.length > 0 && (
        <ContentSection
          heading="Podobne filmy"
          lead="Gatunek, epoka i miasta, teraz w kinach."
        >
          <RelatedMovies
            movies={relatedMovies}
            linkableSlugs={profileIndexable?.movies ?? undefined}
          />
        </ContentSection>
      )}

      <Footer />
    </main>
  );
};

export default MoviePage;

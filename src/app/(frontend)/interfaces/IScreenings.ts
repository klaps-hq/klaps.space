import { ICinemaSummary } from "./ICinema";
import { IMovieHero, IMovieSummary } from "./IMovies";

/** Types of special screenings, as the API's SPECIAL_TYPES. */
export type SpecialType =
  | "cycle"
  | "anniversary"
  | "rerelease"
  | "festival"
  | "meeting"
  | "live_music"
  | "club"
  | "marathon";

/** Distributor of the release a screening belongs to (KLA-82). */
export interface IScreeningDistributor {
  slug: string;
  name: string;
  /** White logo for the dark site. */
  logoUrl: string | null;
  /** The film's page at the distributor, else the distributor's site. */
  url: string | null;
  /** Partner links are marked rel="sponsored". */
  isPartner: boolean;
}

/**
 * Special-screening marks from GET /screenings. Optional because listings
 * keep only the ones that are set (see pickScreeningSpecial).
 */
export interface IScreeningSpecial {
  specialType?: SpecialType | null;
  /** Own label, e.g. "Repremiera RESET". */
  specialLabel?: string | null;
  /** Edition or copy note, e.g. "4K" or "kopia 35 mm". */
  editionNote?: string | null;
  seriesSlug?: string | null;
  distributor?: IScreeningDistributor | null;
}

export interface IScreening extends IScreeningSpecial {
  id: number;
  date: string;
  time: string;
  dateTime: string;
  isDubbing: boolean;
  isSubtitled: boolean;
  cinema: ICinemaSummary;
}

export interface IScreeningGroup {
  movie: IMovieSummary;
  summary: {
    screeningsCount: number;
    cinemasCount: number;
    citiesCount: number;
    cities: string[];
  };
  screenings: IScreening[];
}

export interface IScreeningDetail {
  movie: IMovieHero;
  screening: IScreening;
}

export interface IRandomScreening {
  movie: IMovieHero;
  screening: IScreening;
}

/** One film from GET /screenings/recent: shown here lately, not scheduled now. */
export interface IRecentScreening {
  movie: IMovieSummary;
  /** Wall-clock date of the most recent screening, YYYY-MM-DD. */
  lastScreeningDate: string;
  screeningsCount: number;
  /** Scheduled anywhere in the next 30 days. */
  hasUpcomingScreenings: boolean;
}

/** One cinema from GET /screenings/recent-venues: where a film played lately. */
export interface IRecentVenue {
  cinema: {
    slug: string;
    name: string;
    city: { name: string; slug: string };
  };
  /** Wall-clock date of the film's most recent screening there, YYYY-MM-DD. */
  lastScreeningDate: string;
  screeningsCount: number;
}

/** The venue fields the film page's screenings list renders. */
export interface IMovieScreeningCinema {
  id: number;
  slug: string;
  name: string;
  street: string | null;
  city: { id: number; slug: string; name: string };
}

/** One screening as rendered by the film page's screenings list. */
export interface IMovieScreening {
  id: number;
  date: string;
  time: string;
  dateTime: string;
  cinema: IMovieScreeningCinema;
  /** Special-screening label (screeningSpecialLabel), absent when regular. */
  special?: string;
}

/** [id, dateTime, date, time, cinemaId, specialLabel?] */
export type MovieScreeningTuple =
  | [number, string, string, string, number]
  | [number, string, string, string, number, string];

/**
 * Film page screenings as sent to the client island: each venue once and
 * every screening as a tuple pointing at it. The full IScreening repeated
 * the venue and its city on every showtime, so a re-release with hundreds
 * of showtimes shipped most of its HTML as RSC payload.
 */
export interface IMovieScreeningsPayload {
  cinemas: IMovieScreeningCinema[];
  screenings: MovieScreeningTuple[];
}

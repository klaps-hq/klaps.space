import React from "react";
import type { IScreeningDistributor } from "@/interfaces/IScreenings";

interface MovieDistributorProps {
  distributor: IScreeningDistributor;
}

// Credit for the distributor of the release on screen (KLA-83): its white
// logo, linking to the film's page on its site. Partner links exchange
// traffic, so they are marked sponsored.
const MovieDistributor: React.FC<MovieDistributorProps> = ({ distributor }) => {
  const credit = (
    <>
      <span className="text-[10px] uppercase leading-none tracking-[0.2em] text-white/50">
        Dystrybucja
      </span>
      {distributor.logoUrl ? (
        // Logos differ in aspect ratio, so the height is fixed and the
        // width follows; they are a few kB, below what the optimizer helps.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={distributor.logoUrl}
          alt={distributor.name}
          loading="lazy"
          decoding="async"
          className="h-5 md:h-6 w-auto"
        />
      ) : (
        <span className="text-sm font-medium uppercase leading-none tracking-[0.12em] text-white">
          {distributor.name}
        </span>
      )}
    </>
  );

  if (!distributor.url) {
    return <div className="inline-flex items-center gap-3">{credit}</div>;
  }

  return (
    <a
      href={distributor.url}
      target="_blank"
      rel={
        distributor.isPartner
          ? "sponsored noopener noreferrer"
          : "noopener noreferrer"
      }
      aria-label={`${distributor.name}: film na stronie dystrybutora`}
      className="inline-flex items-center gap-3 opacity-80 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-black"
    >
      {credit}
    </a>
  );
};

export default MovieDistributor;

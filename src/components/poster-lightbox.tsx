"use client";

import type { PosterData } from "./poster";
import { Poster } from "./poster";
import { Modal } from "./ui";

export function PosterLightbox({
  open,
  movie,
  onClose,
}: {
  open: boolean;
  movie: PosterData | null;
  onClose: () => void;
}) {
  if (!movie) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={movie.title}
      contentClassName="flex items-center justify-center bg-black/40 p-4 sm:p-5"
    >
      {movie.posterUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={movie.posterUrl}
          alt={`Постер «${movie.title}»`}
          decoding="async"
          className="max-h-[70dvh] w-auto max-w-full rounded-xl object-contain shadow-pop"
        />
      ) : (
        <Poster movie={movie} variant="xl" className="shadow-pop" />
      )}
    </Modal>
  );
}

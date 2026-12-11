"use client";

import type { CastMember } from "@/lib/types";
import { Modal } from "./ui";

// Увеличенное фото актёра. В списках фотографии маленькие (w185), поэтому
// для просмотра запрашиваем тот же файл в размере w342 — он заметно чётче.
function largePhoto(url: string) {
  return url.replace("/w185/", "/w342/");
}

export function CastLightbox({
  open,
  person,
  onClose,
}: {
  open: boolean;
  person: CastMember | null;
  onClose: () => void;
}) {
  if (!person) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={person.name}
      contentClassName="flex flex-col items-center gap-3 bg-black/40 p-4 sm:p-5"
    >
      {person.profileUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- фото TMDb идёт через наш кэш
        <img
          src={largePhoto(person.profileUrl)}
          alt={`Фото: ${person.name}`}
          decoding="async"
          className="max-h-[68dvh] w-auto max-w-full rounded-xl object-contain shadow-pop"
        />
      ) : (
        <p className="py-6 text-[12px] text-faint">Фото нет</p>
      )}
      {person.character && (
        <p className="max-w-full text-center text-[12px] text-muted">
          {person.character}
        </p>
      )}
    </Modal>
  );
}

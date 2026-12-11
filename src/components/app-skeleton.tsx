"use client";

import { Clapperboard } from "lucide-react";

export function AppSkeleton() {
  return (
    <div className="min-h-dvh" aria-busy="true" aria-label="Загрузка КиноПолки">
      <div className="fixed inset-y-0 left-0 z-30 hidden w-[276px] flex-col border-r border-line bg-surface/70 lg:flex">
        <div className="flex items-center gap-3 px-4 pb-4 pt-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/25 bg-accent-soft text-accent">
            <Clapperboard className="h-[19px] w-[19px]" />
          </div>
          <div>
            <p className="font-display text-[15px] font-semibold text-ink">
              КиноПолка
            </p>
            <p className="mt-0.5 text-[9.5px] uppercase tracking-[0.16em] text-faint">
              ваша фильмотека
            </p>
          </div>
        </div>
        <div className="space-y-2 px-3">
          {Array.from({ length: 9 }, (_, index) => (
            <div
              key={index}
              className="h-8 animate-pulse rounded-lg bg-surface-2"
              style={{ width: `${68 + ((index * 17) % 30)}%` }}
            />
          ))}
        </div>
        <div className="mt-auto border-t border-line p-3">
          <div className="h-14 animate-pulse rounded-xl bg-surface-2" />
        </div>
      </div>

      <div className="lg:pl-[276px]">
        <div className="flex h-[60px] items-center gap-3 border-b border-line px-5">
          <div className="h-7 w-32 animate-pulse rounded bg-surface-2" />
          <div className="ml-auto h-9 w-[260px] animate-pulse rounded-xl bg-surface-2" />
          <div className="h-9 w-28 animate-pulse rounded-xl bg-accent-soft" />
        </div>
        <main className="mx-auto w-full max-w-[1560px] px-5 pb-14 pt-6">
          <div className="h-3 w-24 animate-pulse rounded bg-accent-soft" />
          <div className="mt-3 h-8 w-56 animate-pulse rounded bg-surface-2" />
          <div className="mt-2 h-4 w-96 max-w-full animate-pulse rounded bg-surface-2" />
          <div className="mt-6 flex gap-2">
            {Array.from({ length: 5 }, (_, index) => (
              <div
                key={index}
                className="h-8 w-20 animate-pulse rounded-lg bg-surface-2"
              />
            ))}
          </div>
          <div className="mt-4 space-y-2 rounded-2xl border border-line bg-surface p-3">
            {Array.from({ length: 8 }, (_, index) => (
              <div
                key={index}
                className="flex animate-pulse items-center gap-3 rounded-lg bg-surface-2/60 px-3 py-3"
              >
                <div className="h-12 w-9 rounded bg-surface-3" />
                <div className="h-3 w-44 rounded bg-surface-3" />
                <div className="ml-auto h-6 w-24 rounded-full bg-surface-3" />
              </div>
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}

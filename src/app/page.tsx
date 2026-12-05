import Link from 'next/link';
import { CollectionShowcase } from '@/components/home/CollectionShowcase';
import { HomeGate, ReplayOnboardingButton } from '@/components/home/HomeGate';
import { MAX_EXHIBITION_SLOTS } from '@/lib/constants/exhibition';
import { toShowcaseWork, type ShowcaseWork } from '@/lib/home/showcase';
import { PRE_CINEMA_CATEGORIES } from '@/lib/constants/categories';
import { fetchPublishedBooths } from '@/lib/supabase/booths';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

async function loadPublishedWorks(): Promise<{ count: number; works: ShowcaseWork[] }> {
  try {
    const supabase = await createServerSupabaseClient();
    const booths = await fetchPublishedBooths(supabase);
    const works = booths
      .map(toShowcaseWork)
      .filter((work): work is ShowcaseWork => work !== null);
    return { count: booths.length, works };
  } catch {
    return { count: 0, works: [] };
  }
}

export default async function HomePage() {
  const { count: publishedCount, works } = await loadPublishedWorks();
  const stats: ReadonlyArray<{ value: number; label: string }> = [
    { value: publishedCount, label: 'Karya Tayang' },
    { value: PRE_CINEMA_CATEGORIES.length, label: 'Kategori' },
    { value: MAX_EXHIBITION_SLOTS, label: 'Slot' },
  ];

  return (
    <HomeGate>
      <main className="mx-auto grid min-h-screen max-w-6xl grid-cols-1 items-stretch gap-8 px-6 py-10 md:grid-cols-2 md:gap-12 md:py-16">
        <section className="flex flex-col justify-center gap-6">
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
            Pameran Virtual · Animasi Pra-Sinema
          </p>
          <h1 className="font-display text-5xl font-bold uppercase leading-none tracking-tight text-ink sm:text-6xl lg:text-7xl">
            Museum Animasi Pra-Sinema
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-ink-soft">
            Jelajahi alat optik animasi abad ke-19 dalam galeri 3D — langsung di
            browser, dengan Mode Non-VR atau VR Cardboard.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/exhibition"
              className="rounded-lg border border-ink bg-ink px-6 py-3 text-sm font-semibold text-canvas transition hover:bg-ink-soft"
            >
              Masuk Ruang Pameran
            </Link>
            <ReplayOnboardingButton className="rounded-lg border border-line bg-surface px-6 py-3 text-sm font-semibold text-ink transition hover:border-ink" />
          </div>
          <dl className="mt-2 flex flex-wrap gap-x-10 gap-y-4 border-t border-line pt-6">
            {stats.map((stat) => (
              <div key={stat.label}>
                <dd className="font-poster text-4xl leading-none text-ink">
                  {stat.value}
                </dd>
                <dt className="mt-1 font-mono text-[11px] uppercase tracking-wider text-ink-soft">
                  {stat.label}
                </dt>
              </div>
            ))}
          </dl>
          <p className="text-xs text-ink-soft">
            <Link href="/login" className="underline underline-offset-4 hover:text-ink">
              Masuk Admin
            </Link>
          </p>
        </section>

        <CollectionShowcase works={works} />
      </main>
    </HomeGate>
  );
}

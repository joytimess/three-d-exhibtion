import Link from 'next/link';
import { SceneLoader } from '@/components/three/SceneLoader';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <span className="rounded-full border border-ink/15 bg-accent px-3 py-1 font-mono text-xs font-bold uppercase tracking-widest text-ink">
        Auto-Expand 3D Gallery
      </span>
      <h1 className="font-display text-4xl font-bold uppercase tracking-tight text-ink sm:text-5xl">
        Web 3D Metaverse Exhibition
      </h1>
      <p className="max-w-2xl text-base text-ink-soft">
        Jelajahi ruang pameran 3D modular secara langsung di browser melalui Mode Non-VR maupun Mode VR Google Cardboard.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-4">
        <Link
          href="/exhibition"
          className="rounded-lg bg-ink px-6 py-3 text-sm font-semibold text-canvas transition hover:bg-ink-soft"
        >
          Masuk Ruang Pameran
        </Link>
        <Link
          href="/login"
          className="rounded-lg border border-line bg-surface px-6 py-3 text-sm font-semibold text-ink transition hover:border-ink"
        >
          Masuk Admin
        </Link>
      </div>
      <section
        aria-label="Pratinjau 3D"
        className="mt-4 h-64 w-full overflow-hidden rounded-2xl border border-line bg-muted"
      >
        <SceneLoader />
      </section>
    </main>
  );
}

import Link from 'next/link';
import { SceneLoader } from '@/components/three/SceneLoader';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium uppercase tracking-widest text-cyan-300">
        Auto-Expand 3D Gallery
      </span>
      <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
        Web 3D Metaverse Exhibition
      </h1>
      <p className="max-w-2xl text-base text-slate-300">
        Jelajahi ruang pameran 3D modular secara langsung di browser melalui Mode Non-VR maupun Mode VR Google Cardboard.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-4">
        <Link
          href="/exhibition"
          className="rounded-lg bg-cyan-500 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400"
        >
          Masuk Ruang Pameran
        </Link>
        <Link
          href="/login"
          className="rounded-lg border border-slate-700 bg-slate-900 px-6 py-3 text-sm font-semibold text-slate-100 transition hover:border-slate-500"
        >
          Login Exhibitor / Admin
        </Link>
      </div>
      <section
        aria-label="Pratinjau 3D"
        className="mt-4 h-64 w-full overflow-hidden rounded-2xl border border-slate-800 bg-slate-950"
      >
        <SceneLoader />
      </section>
    </main>
  );
}

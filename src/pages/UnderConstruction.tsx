import { ArrowUpRight, Construction, ShieldCheck } from 'lucide-react';

/**
 * Standalone Under Construction page displayed exclusively for
 * abfindiagov.org and www.abfindiagov.org until the Main Foundation
 * Portal launch is explicitly authorized by the owner.
 *
 * Intentionally does NOT import or reference the Main Portal Home component
 * or any Main Portal layout/routes.
 */
export default function UnderConstruction() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-emerald-950 to-slate-900 text-slate-100 flex items-center justify-center px-6 py-16">
      <div className="max-w-xl w-full rounded-2xl border border-emerald-500/20 bg-slate-900/75 backdrop-blur-md shadow-2xl p-8 sm:p-12 text-center">
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 shadow-inner">
          <Construction className="h-10 w-10" aria-hidden="true" />
        </div>

        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300/90 mb-3">
          Official Digital Portal Notice
        </p>

        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white mb-4">
          Under Construction
        </h1>

        <p className="text-base sm:text-lg text-slate-300 leading-relaxed mb-6">
          The <strong className="text-white font-semibold">Abhinav Bharat Foundation</strong>{' '}
          main web portal is currently undergoing scheduled preparation and is not yet open
          to the public.
        </p>

        <div className="rounded-xl border border-slate-700/80 bg-slate-800/50 p-4 mb-8 flex items-center justify-center gap-2.5 text-sm text-slate-300">
          <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>Please check back soon for the official launch announcement.</span>
        </div>

        <a
          href="https://careers.abfindiagov.org"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 transition-colors px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-950/50"
        >
          Visit Careers &amp; Recruitment Portal
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </a>

        <p className="mt-8 text-xs text-slate-400">
          &copy; {new Date().getFullYear()} Abhinav Bharat Foundation. All rights reserved.
        </p>
      </div>
    </main>
  );
}

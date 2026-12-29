import { Clock } from 'lucide-react';

/**
 * Consistent short Coming Soon page for all other locked Main Portal sections.
 * Distinct from both the Main Domain Coming Soon page and the District Partner page.
 */
const ComingSoon = () => {
  return (
    <section className="min-h-[65vh] bg-slate-50 flex items-center justify-center px-6 py-16 lg:py-24">
      <div className="max-w-xl w-full rounded-2xl bg-white border border-slate-200 shadow-sm p-8 sm:p-12 text-center">
        <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 border border-slate-200 text-primary-800">
          <Clock className="h-7 w-7" aria-hidden="true" />
        </div>

        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 mb-3">
          Coming Soon
        </p>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-primary-950 mb-5">
          We&apos;re Working to Bring You More.
        </h1>

        <div className="space-y-4 text-sm sm:text-base text-slate-600 leading-relaxed mb-6">
          <p>
            This section is currently being updated as part of our ongoing development
            and organisational expansion.
          </p>
          <p>
            We look forward to sharing new information and opportunities with you soon.
          </p>
        </div>

        <p className="text-sm sm:text-base font-semibold text-primary-900">
          Thank You for Your Patience and Support.
        </p>
      </div>
    </section>
  );
};

export default ComingSoon;

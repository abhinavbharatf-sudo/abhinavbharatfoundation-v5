import { Handshake, Lock } from 'lucide-react';

/**
 * Dedicated locked Coming Soon page for /district-partner.
 * Distinct from both the Main Domain Coming Soon page and the general locked-section page.
 *
 * Intentionally does NOT render any registration form, login redirect, EDBP wizard,
 * or payment flow.
 */
const DistrictPartnerComingSoon = () => {
  return (
    <section className="min-h-[70vh] bg-slate-50 flex items-center justify-center px-6 py-16 lg:py-24">
      <div className="max-w-2xl w-full rounded-2xl bg-white border border-primary-100 shadow-sm p-8 sm:p-12 text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-50 border border-primary-100 text-primary-800">
          <Handshake className="h-8 w-8" aria-hidden="true" />
        </div>

        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary-600 mb-3">
          District Partner Initiative
        </p>

        <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-primary-950 mb-6">
          Building Stronger Partnerships. Creating Greater Impact.
        </h1>

        <div className="space-y-4 text-sm sm:text-base text-slate-600 leading-relaxed mb-8">
          <p>
            Abhinav Bharat Foundation is developing its District Partner initiative to
            strengthen collaboration and expand its reach across communities.
          </p>
          <p>
            We are working on a structured programme and partnership framework. Complete
            details and registration opportunities will be announced soon.
          </p>
          <p className="font-semibold text-primary-900 pt-2">
            Stay Connected. Be Part of What&apos;s Next.
          </p>
        </div>

        <button
          type="button"
          disabled
          aria-disabled="true"
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-100 text-slate-500 font-semibold px-7 py-3.5 text-sm cursor-not-allowed select-none"
        >
          <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
          Registration Coming Soon
        </button>
      </div>
    </section>
  );
};

export default DistrictPartnerComingSoon;

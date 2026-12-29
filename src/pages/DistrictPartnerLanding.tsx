import { Link } from 'react-router-dom';
import { ArrowRight, Briefcase, Clock, Handshake, LogIn, ShieldCheck } from 'lucide-react';

/**
 * Safe public informational page for the District Partner section.
 *
 * IMPORTANT: Does NOT expose the unfinished localStorage-backed EDBP assessment
 * wizard, payment flows, or internal admin desks, and does NOT invent programme
 * eligibility, benefits, fees, or commitments.
 */
const DistrictPartnerLanding = () => {
  return (
    <div className="bg-slate-50">
      <section className="relative overflow-hidden bg-gradient-to-br from-primary-950 via-primary-900 to-slate-900 text-white">
        <div className="relative max-w-[1280px] mx-auto px-6 lg:px-12 py-16 lg:py-20">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-accent-saffron-400/30 bg-accent-saffron-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-accent-saffron-300 mb-6">
              <Handshake className="w-4 h-4 shrink-0" aria-hidden="true" />
              District Partner Section
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight mb-5">
              District Partner Programme
            </h1>

            <p className="text-base sm:text-lg text-primary-100/90 leading-relaxed max-w-2xl mb-8">
              Abhinav Bharat Foundation is preparing the online District Partner portal.
              Official programme details and the verified online application workflow will
              be published here once production readiness is confirmed.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
              <Link
                to="/careers"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent-saffron-500 hover:bg-accent-saffron-400 text-primary-950 font-semibold px-7 py-3.5 text-sm transition-colors shadow-lg"
              >
                <Briefcase className="w-4 h-4" aria-hidden="true" />
                Explore Careers
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/15 text-white font-semibold px-7 py-3.5 text-sm transition-colors"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                Login
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-[1280px] mx-auto px-6 lg:px-12 py-12 lg:py-16">
        <div className="rounded-2xl bg-white border border-amber-200 shadow-sm p-6 sm:p-8 flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-primary-950 mb-2">
              Online Registration Portal Preparation in Progress
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-3">
              The interactive District Partner assessment and registration workflow is not
              yet enabled for public production submissions. Official eligibility,
              programme terms, and verified submission steps will only appear here after
              final approval.
            </p>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-primary-800">
              <ShieldCheck className="w-4 h-4 text-accent-green-600" aria-hidden="true" />
              No fees or online registrations are collected on this page.
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default DistrictPartnerLanding;

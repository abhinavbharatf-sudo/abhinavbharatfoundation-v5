import { Link } from 'react-router-dom';
import { ArrowRight, Briefcase, Handshake, Lock } from 'lucide-react';
import { resolvePortalSurface } from '../lib/config/hostnameRouting';

/**
 * Unified Foundation Home / Opportunities landing page shared between:
 * - https://abfindiagov.org/ (and www.abfindiagov.org/)
 * - https://careers.abfindiagov.org/home
 *
 * Rendered inside the original Foundation Header/Footer layout
 * (zero duplicate internal header or footer).
 */
const FoundationOpportunitiesHome = () => {
  const isMainDomain = resolvePortalSurface() === 'under_construction';
  const careersHref = 'https://careers.abfindiagov.org/careers';
  const dpHref = 'https://careers.abfindiagov.org/district-partner';

  return (
    <div className="bg-slate-50 text-slate-900">
      <div className="w-full max-w-[1120px] mx-auto px-6 py-12 sm:py-16 lg:py-20">
        {/* Hero Section */}
        <section className="max-w-3xl mb-12 sm:mb-16">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-50 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#0b192c] mb-5">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" aria-hidden="true" />
            Abhinav Bharat Foundation
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight leading-[1.16] text-[#0b192c] mb-5">
            A New Chapter Is Taking Shape.
          </h1>

          <div className="space-y-3.5 text-[15px] sm:text-base leading-[1.7] text-slate-600 max-w-2xl">
            <p>
              We are growing, evolving and preparing to introduce new initiatives that
              will create meaningful opportunities and lasting impact across communities.
            </p>
            <p>
              Our official website is currently being developed to bring you an enhanced
              experience and a wider range of programmes, services and opportunities.
            </p>
          </div>
        </section>

        {/* Opportunities Section */}
        <section aria-labelledby="opportunities-heading">
          <div className="flex items-center gap-4 mb-6 sm:mb-8">
            <h2
              id="opportunities-heading"
              className="text-lg sm:text-xl font-bold tracking-tight text-[#0b192c] shrink-0"
            >
              Explore Our Opportunities
            </h2>
            <div className="h-px flex-1 bg-slate-200" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {/* Card 1 — Careers (LIVE) */}
            <article className="group flex flex-col justify-between rounded-2xl bg-white border border-slate-200/90 p-7 sm:p-8 shadow-[0_2px_12px_rgba(11,25,44,0.04)] hover:shadow-[0_10px_28px_rgba(11,25,44,0.08)] hover:border-[#0b192c]/25 transition-all duration-200">
              <div>
                <div className="flex items-center justify-between gap-3 mb-5">
                  <div className="w-11 h-11 rounded-xl bg-[#0b192c]/5 border border-[#0b192c]/10 flex items-center justify-center text-[#0b192c]">
                    <Briefcase className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-emerald-800">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                    LIVE
                  </span>
                </div>

                <h3 className="text-xl font-bold text-[#0b192c] mb-2.5">
                  Careers
                </h3>
                <p className="text-[15px] leading-relaxed text-slate-600">
                  Discover career opportunities and become part of our mission.
                </p>
              </div>

              <div className="mt-7 pt-5 border-t border-slate-100">
                {isMainDomain ? (
                  <a
                    href={careersHref}
                    className="inline-flex w-fit items-center justify-center gap-2 rounded-lg bg-[#0b192c] hover:bg-[#173052] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 text-white font-semibold text-sm px-5 py-2.5 min-h-[40px] transition-colors"
                  >
                    <span>Explore Careers</span>
                    <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </a>
                ) : (
                  <Link
                    to="/careers"
                    className="inline-flex w-fit items-center justify-center gap-2 rounded-lg bg-[#0b192c] hover:bg-[#173052] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 text-white font-semibold text-sm px-5 py-2.5 min-h-[40px] transition-colors"
                  >
                    <span>Explore Careers</span>
                    <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </article>

            {/* Card 2 — District Partner (COMING SOON) */}
            <article className="group flex flex-col justify-between rounded-2xl bg-white border border-slate-200/90 p-7 sm:p-8 shadow-[0_2px_12px_rgba(11,25,44,0.04)] hover:shadow-[0_10px_28px_rgba(11,25,44,0.08)] hover:border-slate-300 transition-all duration-200">
              <div>
                <div className="flex items-center justify-between gap-3 mb-5">
                  <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600">
                    <Handshake className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-slate-600">
                    <Lock className="w-3 h-3" aria-hidden="true" />
                    COMING SOON
                  </span>
                </div>

                <h3 className="text-xl font-bold text-[#0b192c] mb-2.5">
                  District Partner
                </h3>
                <p className="text-[15px] leading-relaxed text-slate-600">
                  Explore opportunities for district-level collaboration with Abhinav
                  Bharat Foundation. Our District Partner initiative is currently under
                  development.
                </p>
              </div>

              <div className="mt-7 pt-5 border-t border-slate-100">
                {isMainDomain ? (
                  <a
                    href={dpHref}
                    className="inline-flex w-fit items-center justify-center gap-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 text-[#0b192c] font-semibold text-sm px-5 py-2.5 min-h-[40px] transition-colors"
                  >
                    <span>Explore District Partner</span>
                    <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </a>
                ) : (
                  <Link
                    to="/district-partner"
                    className="inline-flex w-fit items-center justify-center gap-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 text-[#0b192c] font-semibold text-sm px-5 py-2.5 min-h-[40px] transition-colors"
                  >
                    <span>Explore District Partner</span>
                    <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </article>
          </div>
        </section>

        <p className="mt-12 text-center text-sm font-semibold text-[#0b192c]">
          Together, Let&apos;s Create Meaningful Impact.
        </p>
      </div>
    </div>
  );
};

export default FoundationOpportunitiesHome;

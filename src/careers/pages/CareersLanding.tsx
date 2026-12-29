import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  LogIn,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';

const processStages = [
  {
    step: '01',
    icon: Briefcase,
    title: 'Explore Openings',
    description:
      'Review currently published recruitment drives and role requirements on the Careers listing page.',
  },
  {
    step: '02',
    icon: ClipboardCheck,
    title: 'Submit Application',
    description:
      'Complete the guided online application form and provide required details and supporting documents.',
  },
  {
    step: '03',
    icon: Users,
    title: 'Screening & Interview',
    description:
      'Eligible applicants can view scheduling updates and interview notifications through the portal.',
  },
  {
    step: '04',
    icon: FileCheck2,
    title: 'Selection & Updates',
    description:
      'Track application status, document verification, training, and appointment communications securely.',
  },
];

const CareersLanding = () => {
  return (
    <div className="bg-slate-50">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-primary-950 via-primary-900 to-slate-900 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(245,158,11,0.12),transparent_45%)] pointer-events-none" />
        <div className="relative max-w-[1280px] mx-auto px-6 lg:px-12 py-16 lg:py-24">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-accent-saffron-400/30 bg-accent-saffron-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-accent-saffron-300 mb-6">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              Official Careers &amp; Recruitment Portal
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight text-white mb-5">
              Build Your Career with Abhinav Bharat Foundation
            </h1>

            <p className="text-base sm:text-lg text-primary-100/90 leading-relaxed max-w-2xl mb-8">
              Welcome to the dedicated recruitment portal. Browse published employment
              opportunities, apply online, and manage your candidate profile and
              application updates in one secure workspace.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
              <Link
                to="/careers"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent-saffron-500 hover:bg-accent-saffron-400 text-primary-950 font-semibold px-7 py-3.5 text-sm sm:text-base transition-colors shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-saffron-400 focus-visible:ring-offset-2 focus-visible:ring-offset-primary-950"
              >
                Explore Opportunities
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/careers?login=true"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/15 text-white font-semibold px-7 py-3.5 text-sm sm:text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-saffron-400 focus-visible:ring-offset-2 focus-visible:ring-offset-primary-950"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                Candidate Login
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Access Cards */}
      <section className="max-w-[1280px] mx-auto px-6 lg:px-12 -mt-8 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <Link
            to="/careers"
            className="group rounded-xl bg-white border border-primary-100 p-6 shadow-sm hover:shadow-md hover:border-primary-300 transition-all"
          >
            <div className="w-11 h-11 rounded-lg bg-primary-50 text-primary-700 flex items-center justify-center mb-4 group-hover:bg-primary-900 group-hover:text-white transition-colors">
              <Briefcase className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-bold text-primary-950 mb-1.5">
              Active Opportunities
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed mb-3">
              View published recruitment drives, eligibility details, and open positions.
            </p>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-800 group-hover:translate-x-0.5 transition-transform">
              Go to Careers <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </span>
          </Link>

          <Link
            to="/candidate/dashboard"
            className="group rounded-xl bg-white border border-primary-100 p-6 shadow-sm hover:shadow-md hover:border-primary-300 transition-all"
          >
            <div className="w-11 h-11 rounded-lg bg-accent-green-50 text-accent-green-700 flex items-center justify-center mb-4 group-hover:bg-accent-green-600 group-hover:text-white transition-colors">
              <UserCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-bold text-primary-950 mb-1.5">
              Candidate Dashboard
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed mb-3">
              Access your submitted applications, documents, interview schedules, and notices.
            </p>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-green-700 group-hover:translate-x-0.5 transition-transform">
              Open Dashboard <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </span>
          </Link>

          <Link
            to="/careers?login=true"
            className="group rounded-xl bg-white border border-primary-100 p-6 shadow-sm hover:shadow-md hover:border-primary-300 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700"
          >
            <div className="w-11 h-11 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center mb-4 group-hover:bg-primary-900 group-hover:text-white transition-colors">
              <LogIn className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-bold text-primary-950 mb-1.5">
              Candidate Login
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed mb-3">
              Sign in securely with WhatsApp OTP to manage your candidate profile and applications.
            </p>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800 group-hover:translate-x-0.5 transition-transform">
              Proceed to Candidate Login <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </span>
          </Link>
        </div>
      </section>

      {/* Recruitment Process Overview */}
      <section className="max-w-[1280px] mx-auto px-6 lg:px-12 py-16 lg:py-20">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary-700 mb-2">
            How Recruitment Works
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-primary-950 mb-3">
            Application &amp; Selection Process
          </h2>
          <p className="text-sm sm:text-base text-slate-600">
            Follow the standard portal workflow from reviewing a published opportunity
            through verification and status updates.
          </p>
        </div>

        {/* Horizontal Stepper / Stepbar (desktop & tablet horizontal, mobile vertical rail) */}
        <ol
          aria-label="Application and Selection Process steps"
          className="relative grid grid-cols-1 md:grid-cols-4 gap-8 md:gap-6"
        >
          {/* Connecting horizontal rail (desktop/tablet) */}
          <div
            aria-hidden="true"
            className="hidden md:block absolute top-6 left-[12.5%] right-[12.5%] h-0.5 bg-primary-200"
          />
          {processStages.map((stage, idx) => (
            <li
              key={stage.step}
              className="relative flex md:flex-col items-start md:items-center md:text-center gap-4 md:gap-0"
            >
              {/* Connecting vertical rail (mobile) */}
              {idx < processStages.length - 1 && (
                <div
                  aria-hidden="true"
                  className="md:hidden absolute left-6 top-12 -bottom-8 w-0.5 bg-primary-200"
                />
              )}
              <div className="relative z-10 w-12 h-12 rounded-full bg-primary-900 text-white border-4 border-white shadow-sm flex items-center justify-center shrink-0 md:mb-4">
                <stage.icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block text-[11px] font-bold text-primary-700 tracking-widest mb-1">
                  STEP {stage.step}
                </span>
                <h3 className="text-base font-bold text-primary-950 mb-1.5">
                  {stage.title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed max-w-[260px] md:mx-auto">
                  {stage.description}
                </p>
              </div>
            </li>
          ))}
        </ol>

        {/* Bottom Advisory */}
        <div className="mt-12 rounded-xl border border-primary-100 bg-primary-50/70 p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="flex items-start gap-3">
            <CheckCircle2
              className="w-5 h-5 text-accent-green-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-base font-bold text-primary-950">
                Ready to review current openings?
              </h3>
              <p className="text-sm text-slate-600 mt-0.5">
                Visit the Careers listing page to view all published drives and position details.
              </p>
            </div>
          </div>
          <Link
            to="/careers"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary-900 hover:bg-primary-800 text-white font-semibold px-6 py-3 text-sm transition-colors shrink-0"
          >
            Explore Opportunities
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
};

export default CareersLanding;

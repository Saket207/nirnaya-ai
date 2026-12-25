import React, { Component, Suspense, lazy, useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Sparkles,
  ArrowRight,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Users2,
  BookOpen,
  UserCheck,
  CheckCircle2,
  TrendingUp,
  Activity,
  Layers,
  FileText,
  Lock,
  ChevronRight,
  ChevronLeft,
  ExternalLink,
  Cpu,
  Compass,
  Briefcase,
  Zap,
  BarChart3,
  Server
} from 'lucide-react';
import { useAuth, ROLES } from '../context/AuthContext';
import { api } from '../api/api';

// Photos: StockSnap (CC0, free for any use). Hands: Michelangelo, "The Creation of Adam" (public domain, via Wikimedia Commons).
// All files are stored in /public/images, so nothing is loaded from another website.
const ASSETS = {
  processObserve: '/images/step-observe.webp',
  processQuantify: '/images/step-quantify.webp',
  processExplain: '/images/step-explain.webp',
  processIntervene: '/images/step-intervene.webp',
  handLeft: '/images/hand-left.webp',
  handRight: '/images/hand-right.webp',
};

const PHOTOS = [
  { src: '/images/team-talk.webp', alt: 'Three colleagues talking over coffee', caption: 'Most people leave a manager, not a company. The score tells you who to talk to first.' },
  { src: '/images/team-meeting.webp', alt: 'A team taking notes around a table', caption: 'Plans are made by people. Each step quotes the policy that allows it.' },
  { src: '/images/team-table.webp', alt: 'Laptops and notebooks on a shared work table', caption: 'New joiners get a dated 90-day checklist and a buddy from day one.' },
];

const Scene = lazy(() => import('../three/Scene'));

/* Without WebGL, show a plain retro panel instead of the 3D gauge. */
class SceneGuard extends Component {
  constructor(p) { super(p); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <div className="flex h-full items-center justify-center font-mono text-xs uppercase tracking-widest text-[#7A736E]">Risk, reasons, next steps</div>;
    return this.props.children;
  }
}

const MORE_TOOLS = [
  { icon: CheckCircle2, title: 'Action tracker', text: 'Track each plan step with an owner and a due date, add 1:1 notes, and watch the score history to see if it worked.' },
  { icon: Activity, title: 'Confidential pulse', text: 'Employees answer four quick questions. HR sees team averages only, and groups smaller than 3 stay hidden.' },
  { icon: FileText, title: 'Exit log', text: 'Record who left and why, and see whether the model had flagged them in the 90 days before.' },
  { icon: ShieldCheck, title: 'Fairness report', text: 'Age, gender and marital status are never used. The report shows how the model treats each group anyway.' },
  { icon: Compass, title: 'Internal moves', text: 'Open roles matched to people by their skills, so a move can keep someone who would otherwise leave.' },
  { icon: BookOpen, title: 'Your own policies', text: 'Admins upload policy files (txt, md, pdf, docx). Questions the helper could not answer are listed to fix.' },
  { icon: Layers, title: 'CSV import and export', text: 'Every row is checked before anything is saved. The export includes each score and its main reason.' },
  { icon: Lock, title: 'Roles and audit log', text: 'Employees, HR staff and HR admins each see only their pages, and every change is logged.' },
];

const HomePage = () => {
  const navigate = useNavigate();
  const { isAuthenticated, user, login } = useAuth();

  // Scroll Progress across entire page
  const [pageScrollProgress, setPageScrollProgress] = useState(0);

  // Michelangelo Hands Coming Together scroll progress [0 -> 1]
  const [handsProgress, setHandsProgress] = useState(0);
  const handsSectionRef = useRef(null);

  // One click signs in with a demo account when the server offers one; otherwise open the sign-in page.
  const handleQuickLaunch = async (email = 'hr@nirnaya.demo') => {
    try {
      const accounts = await api.demoAccounts();
      const acc = accounts.find((a) => a.email === email) || accounts[0];
      if (acc?.password) {
        const u = await login(acc.email, acc.password);
        navigate(u.role === ROLES.EMPLOYEE ? '/me' : '/dashboard');
        return;
      }
    } catch {
      /* fall through to the sign-in page */
    }
    navigate('/login');
  };

  // 4-step process data matching Noovotic layout
  const processSteps = [
    {
      step: 'Step 1',
      number: '01',
      title: 'Observe',
      iconType: 'quad',
      description: 'We read 13 work facts about each person, such as overtime, time since promotion, pay against the same level and work-life balance.',
      badge: 'Employee records',
      image: ASSETS.processObserve,
      metric: '13 facts per person'
    },
    {
      step: 'Step 2',
      number: '02',
      title: 'Quantify',
      iconType: 'star',
      description: 'An XGBoost model trained on 1,470 sample records estimates the chance of leaving and puts each person in a Low, Medium or High band.',
      badge: 'XGBoost Risk Classifier',
      image: ASSETS.processQuantify,
      metric: '0.82 ROC AUC'
    },
    {
      step: 'Step 3',
      number: '03',
      title: 'Explain',
      iconType: 'hex',
      description: 'SHAP values show how much each fact pushed the score up or down, in percentage points, so every score has named reasons.',
      badge: 'SHAP Attribution Engine',
      image: ASSETS.processExplain,
      metric: 'Reasons for every score'
    },
    {
      step: 'Step 4',
      number: '04',
      title: 'Intervene',
      iconType: 'compass',
      description: 'A plan built from the person\'s own reasons, each step quoting the policy that allows it. A manager always makes the final decision.',
      badge: 'Suggested next step',
      image: ASSETS.processIntervene,
      metric: 'A person decides'
    }
  ];

  // Scroll listener for Top Progress Bar and Hands Parallax
  useEffect(() => {
    const handleScroll = () => {
      // 1. Overall page progress
      const totalDocHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (totalDocHeight > 0) {
        setPageScrollProgress(Math.min(100, Math.max(0, (window.scrollY / totalDocHeight) * 100)));
      }

      // 2. Hands Parallax Progress (Smooth reach towards center)
      if (handsSectionRef.current) {
        const rect = handsSectionRef.current.getBoundingClientRect();
        const windowH = window.innerHeight;
        
        // Progress goes 0 to 1 as section enters viewport towards center
        const start = windowH;
        const end = windowH * 0.25;
        const current = rect.top;
        
        const progress = Math.min(1, Math.max(0, (start - current) / (start - end)));
        setHandsProgress(progress);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll(); // Initial check

    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className="min-h-screen bg-[#FBF4EF] text-[#312C29] selection:bg-[#D9684C] selection:text-white font-sans">
      {/* ── 0. Top Reading Progress Indicator (Noovotic Terracotta Accent) ── */}
      <div
        className="fixed top-0 left-0 h-[3px] bg-[#D9684C] z-[70] transition-[width] duration-150 ease-out"
        style={{ width: `${pageScrollProgress}%` }}
      />

      {/* ── 1. Top Navigation Bar (Noovotic Minimalist Header) ── */}
      <header className="sticky top-0 z-50 bg-[#FBF4EF]/95 backdrop-blur-md border-b border-[#DED1C9] px-6 lg:px-12 h-20 flex items-center justify-between transition-all">
        {/* Brand Logo */}
        <Link to="/" className="flex items-center gap-3 group">
          <div className="w-10 h-10 rounded-xl bg-[#312C29] text-[#D9684C] flex items-center justify-center font-heading font-bold shadow-md shadow-[#312C29]/15 group-hover:scale-105 transition-transform">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xl font-heading font-bold tracking-tight text-[#312C29]">
                Nirnaya<span className="text-[#D9684C]">.ai</span>
              </span>
              <span className="text-[10px] font-bold bg-[#FDEAE5] text-[#B2553E] px-2 py-0.5 rounded-full border border-[#D9684C]/30 uppercase tracking-wider">
                v2.0
              </span>
            </div>
            <p className="text-[10px] text-[#7A736E] font-medium tracking-wide">Workforce Intelligence</p>
          </div>
        </Link>

        {/* Center Nav Anchors */}
        <nav className="hidden md:flex items-center gap-8 text-xs font-semibold text-[#5D5753]">
          <a href="#solutions" className="hover:text-[#312C29] transition-colors">Solutions</a>
          <a href="#process" className="hover:text-[#312C29] transition-colors">4-Step Process</a>
          <a href="#cases" className="hover:text-[#312C29] transition-colors">Example</a>
          <a href="#get-started" className="hover:text-[#312C29] transition-colors">Action Center</a>
          <a href="#governance" className="hover:text-[#312C29] transition-colors">Governance</a>
        </nav>

        {/* Right CTA / Auth Status */}
        <div className="flex items-center gap-3">
          <div className="hidden lg:flex items-center gap-2 text-xs text-[#5D5753] bg-white px-3.5 py-1.5 rounded-full border border-[#DED1C9]">
            <span className="w-2 h-2 rounded-full bg-[#2E7D32]" />
            <span className="font-mono text-[11px]">DSCE Hackathon 2026</span>
          </div>

          {isAuthenticated ? (
            <button
              onClick={() => navigate(user?.role === ROLES.EMPLOYEE ? '/me' : '/dashboard')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#312C29] hover:bg-[#1C1816] text-white text-xs font-semibold shadow-xs transition-all active:scale-95"
            >
              <span>Go to Dashboard</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={() => navigate('/login')}
                className="px-4 py-2 text-xs font-semibold text-[#5D5753] hover:text-[#312C29] transition-colors"
              >
                Sign In
              </button>
              <button
                onClick={() => handleQuickLaunch()}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#312C29] hover:bg-[#1C1816] text-white text-xs font-semibold shadow-xs transition-all active:scale-95"
              >
                <span>Launch Demo</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* ── 2. Hero Section: Editorial Intelligence Canvas ── */}
      <section className="relative px-6 lg:px-12 pt-14 pb-20 max-w-7xl mx-auto overflow-hidden">
        {/* Subtle decorative glow */}
        <div className="absolute top-0 right-1/4 w-96 h-96 bg-[#D9684C]/10 rounded-full blur-3xl pointer-events-none" />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left 7 Columns: Vision & Headline */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#FDEAE5] text-[#B2553E] border border-[#D9684C]/30 text-xs font-bold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-[#D9684C]" />
              <span>AI-Driven Workforce Intelligence & Policy Governance</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-heading font-extrabold tracking-tight text-[#312C29] leading-[1.08]">
              Giving your workforce decisions the intelligence they truly deserve.
            </h1>

            <p className="text-base sm:text-lg text-[#5D5753] leading-relaxed max-w-2xl">
              Don't wait for the exit interview. Nirnaya shows who may leave and why, with an XGBoost risk score, clear reasons from SHAP, and a simple policy helper. This demo uses sample data.
            </p>

            {/* CTAs and 1-Click Persona Triggers */}
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                onClick={() => handleQuickLaunch()}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#312C29] hover:bg-[#1C1816] text-white text-xs font-bold shadow-md shadow-[#312C29]/15 transition-all active:scale-95"
              >
                <span>Explore Live Platform</span>
                <ArrowRight className="w-4 h-4 text-[#D9684C]" />
              </button>

              <button
                onClick={() => navigate('/login')}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white hover:bg-[#F5E9DF] text-[#312C29] border border-[#DED1C9] text-xs font-bold transition-all shadow-2xs"
              >
                <span>Select User Persona</span>
              </button>
            </div>

            {/* Founder & Research Charter Card */}
            <div className="p-4 rounded-2xl bg-[#FAF6F2] border border-[#DED1C9] flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-8">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#312C29] text-[#D9684C] font-heading font-bold flex items-center justify-center text-sm shadow-xs flex-shrink-0">
                  CC
                </div>
                <div>
                  <h4 className="text-xs font-heading font-bold text-[#312C29]">Team Curious Coders</h4>
                  <p className="text-[11px] text-[#7A736E]">Dayananda Sagar College of Engineering • AI in HR</p>
                </div>
              </div>

              <div className="flex items-center gap-4 text-xs text-[#5D5753]">
                <div className="border-l border-[#DED1C9] pl-4 hidden sm:block">
                  <span className="block text-[10px] uppercase font-bold text-[#7A736E]">ROC AUC</span>
                  <strong className="font-mono text-[#312C29] text-sm">0.82</strong>
                </div>
                <div className="border-l border-[#DED1C9] pl-4">
                  <span className="block text-[10px] uppercase font-bold text-[#7A736E]">Policy Books</span>
                  <strong className="font-mono text-[#312C29] text-sm">4 Handbooks</strong>
                </div>
                <div className="border-l border-[#DED1C9] pl-4">
                  <span className="block text-[10px] uppercase font-bold text-[#7A736E]">Sample staff</span>
                  <strong className="font-mono text-[#2E7D32] text-sm">28</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Right 5 Columns: Visual Image & Floating UI Mockup */}
          <div className="lg:col-span-5 relative">
            <div className="relative mx-auto max-w-md lg:max-w-none">
              {/* Main Editorial Image */}
              <div className="relative h-[420px] rounded-3xl overflow-hidden border border-[#312C29] shadow-[5px_5px_0_0_#312C29] bg-[#F6EDE5]">
                <SceneGuard>
                  <Suspense fallback={<div className="h-full w-full animate-pulse bg-[#F2EAE3]" />}>
                    <Scene />
                  </Suspense>
                </SceneGuard>
                <span className="absolute right-4 top-4 rounded-full border border-[#DED1C9] bg-white/85 px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-[#7A736E]">Move your mouse</span>
              </div>

              {/* Floating Live AI Risk Card */}
              <div className="absolute -bottom-8 -left-6 sm:-left-8 bg-white p-5 rounded-2xl border border-[#DED1C9] shadow-2xl max-w-xs animate-in slide-in-from-bottom-6">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#2E7D32] animate-pulse" />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#7A736E]">Sample card</span>
                  </div>
                  <span className="text-[10px] font-bold bg-[#E8F5E9] text-[#2E7D32] px-2 py-0.5 rounded-full border border-[#A5D6A7]">
                    Low Risk (16%)
                  </span>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#312C29]">Kavya Menon • Machine Learning Engineer</div>
                  <div className="p-2.5 rounded-xl bg-[#FAF6F2] border border-[#DED1C9] text-[11px] text-[#5D5753] leading-relaxed">
                    <strong className="text-[#312C29]">Why:</strong> 13 hours of overtime a week adds 10.5 points; stock options (level 1) take 7.9 points off.
                  </div>
                  <div className="flex items-center justify-between pt-1 text-[10px] text-[#7A736E]">
                    <span>Sample person from the demo data</span>
                    <span className="text-[#2E7D32] font-bold">Example</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 3. Strategic Values (Noovotic's "Our Core Values Guide All We Do") ── */}
      <section className="px-6 lg:px-12 py-16 bg-[#FAF6F2] border-y border-[#DED1C9]">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="max-w-xl space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#D9684C]">Foundational Pillars</span>
            <h2 className="text-3xl font-heading font-bold text-[#312C29]">
              Our core values guide every workforce decision.
            </h2>
            <p className="text-xs text-[#7A736E]">
              We engineered Nirnaya to replace intuition-based guessing with transparent mathematics and strict organizational governance.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-7 rounded-2xl border border-[#DED1C9] shadow-xs space-y-4 hover:border-[#D9684C]/40 transition-colors">
              <div className="w-12 h-12 rounded-xl bg-[#FAF6F2] text-[#D9684C] flex items-center justify-center font-bold">
                <Cpu className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-heading font-bold text-[#312C29]">Explainability Over Black Boxes</h3>
              <p className="text-xs text-[#5D5753] leading-relaxed">
                HR leaders cannot defend algorithmic decisions they cannot explain. Nirnaya uses TreeSHAP attribution to show which facts pushed each score up or down.
              </p>
            </div>

            <div className="bg-white p-7 rounded-2xl border border-[#DED1C9] shadow-xs space-y-4 hover:border-[#D9684C]/40 transition-colors">
              <div className="w-12 h-12 rounded-xl bg-[#FAF6F2] text-[#D9684C] flex items-center justify-center font-bold">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-heading font-bold text-[#312C29]">People Make the Decision</h3>
              <p className="text-xs text-[#5D5753] leading-relaxed">
                The score is only a signal. It helps a manager choose who to talk to first. It must never be used to fire, reject or judge a person.
              </p>
            </div>

            <div className="bg-white p-7 rounded-2xl border border-[#DED1C9] shadow-xs space-y-4 hover:border-[#D9684C]/40 transition-colors">
              <div className="w-12 h-12 rounded-xl bg-[#FAF6F2] text-[#D9684C] flex items-center justify-center font-bold">
                <Activity className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-heading font-bold text-[#312C29]">Test a Change First</h3>
              <p className="text-xs text-[#5D5753] leading-relaxed">
                Change one fact, such as overtime, and calculate again. You can see what may help before you act.
              </p>
            </div>
          </div>

          {/* Photo strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PHOTOS.map((p, i) => (
              <figure key={p.src} className="group space-y-3">
                <div className={`overflow-hidden rounded-2xl border border-[#312C29] shadow-[4px_4px_0_0_#312C29] transition-transform duration-300 group-hover:-translate-y-1 ${i === 1 ? 'md:translate-y-6' : ''}`}>
                  <img src={p.src} alt={p.alt} loading="lazy" className="h-56 w-full object-cover sepia-[.3] saturate-[.8] transition-all duration-500 group-hover:scale-105 group-hover:sepia-0 group-hover:saturate-100" />
                </div>
                <figcaption className={`text-xs text-[#5D5753] leading-relaxed ${i === 1 ? 'md:translate-y-6' : ''}`}>{p.caption}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* ── 4. Areas of Expertise / Core Capabilities Matrix ── */}
      <section id="solutions" className="px-6 lg:px-12 py-20 max-w-7xl mx-auto space-y-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-xl space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#D9684C]">Platform Architecture</span>
            <h2 className="text-3xl sm:text-4xl font-heading font-bold text-[#312C29]">
              Feature highlights that power modern workforce intelligence.
            </h2>
          </div>
          <p className="text-xs text-[#7A736E] max-w-md">
            Four specialized engines working in concert to connect HR data with better decisions.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Card 1 */}
          <div className="bg-white p-6 rounded-3xl border border-[#DED1C9] shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow group">
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-xl bg-[#312C29] text-[#FBF4EF] flex items-center justify-center font-bold text-xs">
                01
              </div>
              <h3 className="text-base font-heading font-bold text-[#312C29]">XGBoost & SHAP Risk Engine</h3>
              <p className="text-xs text-[#5D5753] leading-relaxed">
                Trained on 1,470 sample HR records (ROC AUC 0.82 on people it never saw). Gives each person a score with named reasons and a live what-if.
              </p>
            </div>
            <div className="pt-6 border-t border-[#DED1C9] mt-6">
              <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D9684C] group-hover:text-[#B2553E] transition-colors">
                <span>View Risk Dashboard</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 2 */}
          <div className="bg-white p-6 rounded-3xl border border-[#DED1C9] shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow group">
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-xl bg-[#312C29] text-[#FBF4EF] flex items-center justify-center font-bold text-xs">
                02
              </div>
              <h3 className="text-base font-heading font-bold text-[#312C29]">10 Department Rollups</h3>
              <p className="text-xs text-[#5D5753] leading-relaxed">
                Average risk, the most common reasons and a confidential pulse for each team, plus a team what-if: cap overtime or raise pay and see the new numbers.
              </p>
            </div>
            <div className="pt-6 border-t border-[#DED1C9] mt-6">
              <Link to="/teams" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D9684C] group-hover:text-[#B2553E] transition-colors">
                <span>Inspect Team Rollups</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 3 */}
          <div className="bg-white p-6 rounded-3xl border border-[#DED1C9] shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow group">
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-xl bg-[#312C29] text-[#FBF4EF] flex items-center justify-center font-bold text-xs">
                03
              </div>
              <h3 className="text-base font-heading font-bold text-[#312C29]">Policy Q&A Intelligence</h3>
              <p className="text-xs text-[#5D5753] leading-relaxed">
                Searches 4 sample policy files (or the ones you upload) and quotes the exact section. If a question isn't covered, it says so.
              </p>
            </div>
            <div className="pt-6 border-t border-[#DED1C9] mt-6">
              <Link to="/policy" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D9684C] group-hover:text-[#B2553E] transition-colors">
                <span>Ask Policy Assistant</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 4 */}
          <div className="bg-white p-6 rounded-3xl border border-[#DED1C9] shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow group">
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-xl bg-[#312C29] text-[#FBF4EF] flex items-center justify-center font-bold text-xs">
                04
              </div>
              <h3 className="text-base font-heading font-bold text-[#312C29]">AI Onboarding Studio</h3>
              <p className="text-xs text-[#5D5753] leading-relaxed">
                Reads a pasted or uploaded resume, fills the profile with only what it says, then makes a dated 30-60-90 day checklist with a buddy.
              </p>
            </div>
            <div className="pt-6 border-t border-[#DED1C9] mt-6">
              <Link to="/onboarding" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D9684C] group-hover:text-[#B2553E] transition-colors">
                <span>Launch Onboarding</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* More tools added after the hackathon */}
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            <span className="w-6 h-[2px] bg-[#D9684C]" />
            <span className="text-[11px] font-bold uppercase tracking-widest text-[#D9684C]">And the tools around them</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {MORE_TOOLS.map(({ icon: Icon, title, text }) => (
              <div key={title} className="retro-card bg-white p-5 rounded-2xl border border-[#DED1C9] space-y-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#FDEAE5] text-[#B2553E] flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-heading font-bold text-[#312C29]">{title}</h3>
                <p className="text-xs text-[#5D5753] leading-relaxed">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 5. OUR 4-STEP PROCESS (Full 4-Column Grid — 100% Contained, Zero Cut-Off) ── */}
      <section id="process" className="py-20 lg:py-24 bg-[#221D1A] text-white border-y border-[#312C29]">
        <div className="max-w-7xl mx-auto px-6 lg:px-12 space-y-12">
          {/* Header Row: Label, Title, and (06) indicator */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-white/10">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-[2px] bg-[#D9684C]" />
                <span className="text-[11px] font-bold uppercase tracking-widest text-[#D9684C]">
                  Our 4-Step Process
                </span>
              </div>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-heading font-extrabold text-white tracking-tight leading-tight">
                A process that begins with common sense.
              </h2>
              <p className="text-xs sm:text-sm text-white/70 leading-relaxed pt-1">
                How Nirnaya turns employee records into a clear score, reasons and a next step.
              </p>
            </div>

            <div className="flex items-center gap-4 self-start md:self-auto">
              <div className="text-3xl sm:text-4xl font-heading font-light text-[#D9684C] tracking-tight">
                (06)
              </div>
            </div>
          </div>

          {/* All 4 Process Cards in a Clean 4-Column Responsive Grid — Zero Cut-Off */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {processSteps.map((step, idx) => (
              <div
                key={step.step}
                className="bg-white rounded-3xl border border-[#DED1C9] shadow-xl text-[#312C29] p-6 flex flex-col justify-between hover:-translate-y-1.5 transition-all duration-300 group"
              >
                {/* Top Row: Step Tag + Glyph Icon */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[#EFE7E1]">
                    <span className="text-[11px] font-bold uppercase tracking-widest text-[#7A736E]">
                      {step.step} • {step.number}
                    </span>

                    {/* Terracotta glyph icon */}
                    <div className="text-[#D9684C]">
                      {step.iconType === 'quad' && (
                        <div className="grid grid-cols-2 gap-1 w-4 h-4">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#D9684C]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#D9684C]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#D9684C]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#D9684C]" />
                        </div>
                      )}
                      {step.iconType === 'star' && (
                        <div className="text-lg font-bold leading-none select-none">
                          ✱
                        </div>
                      )}
                      {step.iconType === 'hex' && (
                        <div className="text-lg font-bold leading-none select-none">
                          ✧
                        </div>
                      )}
                      {step.iconType === 'compass' && (
                        <div className="w-4 h-4 rounded-full border-2 border-[#D9684C] flex items-center justify-center">
                          <span className="w-1 h-1 bg-[#D9684C] rounded-full" />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Title & Description */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xl font-heading font-bold text-[#312C29]">
                        {step.title}
                      </h3>
                      <span className="text-[10px] font-mono text-[#D9684C] font-semibold bg-[#FDEAE5] px-2 py-0.5 rounded-full">
                        {step.metric}
                      </span>
                    </div>
                    <p className="text-xs text-[#5D5753] leading-relaxed">
                      {step.description}
                    </p>
                  </div>
                </div>

                {/* High-Resolution Monochrome Media & Footer */}
                <div className="pt-4 space-y-3">
                  <div className="h-[140px] rounded-2xl overflow-hidden border border-[#DED1C9] bg-[#FAF6F2]">
                    <img
                      src={step.image}
                      alt={step.title}
                      loading="lazy" className="w-full h-full object-cover sepia-[.35] saturate-[.7] contrast-[1.05] group-hover:sepia-0 group-hover:saturate-100 group-hover:scale-105 transition-all duration-500"
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#7A736E] pt-2 border-t border-[#EFE7E1]">
                    <span className="font-semibold text-[#312C29]">{step.badge}</span>
                    <span className="text-[#D9684C] font-bold">Step 0{idx + 1}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Full-Width Terracotta CTA Action Card — Cleanly Included with Zero Cut-Off */}
          <div className="bg-[#D9684C] rounded-3xl p-8 sm:p-10 text-white shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-block text-[10px] font-bold uppercase tracking-widest text-white/80 bg-white/20 px-3 py-1 rounded-full">
                Hackathon Demo
              </span>
              <h3 className="text-2xl sm:text-3xl font-heading font-extrabold text-white tracking-tight">
                Ready to try it with sample data?
              </h3>
              <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
                Empower HR leaders and team managers with a risk score, clear reasons and a simple next step.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 flex-shrink-0">
              <button
                onClick={() => handleQuickLaunch()}
                className="px-7 py-3.5 rounded-full bg-[#312C29] hover:bg-[#1C1816] text-white text-xs font-bold shadow-md transition-all active:scale-95 text-center"
              >
                Launch Platform
              </button>
              <button
                onClick={() => navigate('/login')}
                className="px-6 py-3.5 rounded-full bg-white/20 hover:bg-white/30 text-white text-xs font-semibold transition-colors text-center"
              >
                Select Role
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── 6. Worked example from the sample data ── */}
      <section id="cases" className="px-6 lg:px-12 py-20 max-w-7xl mx-auto space-y-10">
        <div className="max-w-xl space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#D9684C]">Example from the sample data</span>
          <h2 className="text-3xl sm:text-4xl font-heading font-bold text-[#312C29]">
            See what could help one person.
          </h2>
          <p className="text-xs text-[#7A736E]">
            A sample new joiner: 8 months in, 20 hours of overtime a week, job level 1, work-life balance 1 of 4. Try the same steps in the what-if on any person.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-3xl border border-[#DED1C9] p-7 shadow-xs space-y-3">
            <strong className="block text-5xl font-heading font-extrabold text-[#C62828]">87%</strong>
            <h3 className="text-base font-heading font-bold text-[#312C29]">Today: high risk</h3>
            <p className="text-xs text-[#5D5753] leading-relaxed">New to the company, regular overtime, a low job level and poor work-life balance.</p>
          </div>
          <div className="bg-white rounded-3xl border border-[#DED1C9] p-7 shadow-xs space-y-3">
            <strong className="block text-5xl font-heading font-extrabold text-[#D9684C]">56%</strong>
            <h3 className="text-base font-heading font-bold text-[#312C29]">Overtime stops: still high</h3>
            <p className="text-xs text-[#5D5753] leading-relaxed">Change overtime from 20 hours to zero, and calculate again.</p>
          </div>
          <div className="bg-white rounded-3xl border border-[#DED1C9] p-7 shadow-xs space-y-3">
            <strong className="block text-5xl font-heading font-extrabold text-[#2E7D32]">27%</strong>
            <h3 className="text-base font-heading font-bold text-[#312C29]">Better balance: medium risk</h3>
            <p className="text-xs text-[#5D5753] leading-relaxed">Raise work-life balance to 3 out of 4 as well. The model gives a new score and new reasons.</p>
          </div>
        </div>
      </section>

      {/* ── 8. EXACT NOOVOTIC MICHELANGELO CREATION OF ADAM HANDS CTA ── */}
      {/* Hands moving inwards towards each other as user scrolls */}
      <section
        id="get-started"
        ref={handsSectionRef}
        className="relative px-6 lg:px-12 py-24 bg-[#FAF6F2] border-b border-[#DED1C9] overflow-hidden min-h-[520px] lg:min-h-[560px] flex items-center justify-center"
      >
        {/* Subtle spherical wireframe background pattern from Noovotic */}
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-30">
          <svg
            className="w-[1000px] h-[600px] max-w-none text-[#DED1C9]"
            viewBox="0 0 1000 600"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
          >
            <ellipse cx="500" cy="300" rx="460" ry="260" strokeDasharray="3 3" />
            <ellipse cx="500" cy="300" rx="340" ry="260" />
            <ellipse cx="500" cy="300" rx="200" ry="260" strokeDasharray="2 2" />
            <line x1="500" y1="40" x2="500" y2="560" stroke="#D9684C" strokeWidth="1.5" />
            <circle cx="500" cy="230" r="4" fill="#D9684C" />
          </svg>
        </div>

        {/* Left Hand: Points to the right, moves inwards as user scrolls into view */}
        <div
          className="absolute left-0 top-1/2 -translate-y-1/2 pointer-events-none transition-transform duration-300 ease-out z-10 w-[220px] sm:w-[340px] md:w-[420px] lg:w-[500px] max-w-[38vw]"
          style={{
            transform: `translate3d(${(1 - handsProgress) * -100}px, -50%, 0)`
          }}
        >
          <img
            src={ASSETS.handLeft}
            alt="Hand reaching from left"
            loading="lazy" style={{ WebkitMaskImage: 'radial-gradient(ellipse 72% 68% at 50% 50%, #000 52%, transparent 100%)', maskImage: 'radial-gradient(ellipse 72% 68% at 50% 50%, #000 52%, transparent 100%)' }} className="w-full object-contain sepia-[.25] contrast-[1.03] select-none"
          />
        </div>

        {/* Right Hand: Points to the left, moves inwards as user scrolls into view */}
        <div
          className="absolute right-0 top-1/2 -translate-y-1/2 pointer-events-none transition-transform duration-300 ease-out z-10 w-[220px] sm:w-[340px] md:w-[420px] lg:w-[500px] max-w-[38vw]"
          style={{
            transform: `translate3d(${(1 - handsProgress) * 100}px, -50%, 0)`
          }}
        >
          <img
            src={ASSETS.handRight}
            alt="Hand reaching from right"
            loading="lazy" style={{ WebkitMaskImage: 'radial-gradient(ellipse 72% 68% at 50% 50%, #000 52%, transparent 100%)', maskImage: 'radial-gradient(ellipse 72% 68% at 50% 50%, #000 52%, transparent 100%)' }} className="w-full object-contain sepia-[.25] contrast-[1.03] select-none"
          />
        </div>

        {/* Center Content: Exact typography & CTA from Noovotic screenshot 2 */}
        <div className="relative z-20 text-center max-w-xl mx-auto space-y-6 px-4">
          <div className="inline-flex items-center justify-center w-2 h-2 rounded-full bg-[#D9684C] mb-2 animate-ping" />
          
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-heading font-extrabold text-[#312C29] tracking-tight leading-[1.12]">
            Get started with Nirnaya today
          </h2>

          <p className="text-xs sm:text-sm text-[#5D5753] leading-relaxed max-w-md mx-auto">
            Risk scores, clear reasons and company policies in one place.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            {/* Primary Noovotic Dark Button with Glowing Dot */}
            <button
              onClick={() => handleQuickLaunch()}
              className="inline-flex items-center gap-3 px-8 py-4 rounded-full bg-[#312C29] hover:bg-[#1C1816] text-white text-xs font-bold tracking-wider uppercase shadow-xl transition-all active:scale-95 group"
            >
              <span className="w-2 h-2 rounded-full bg-[#D9684C] group-hover:scale-125 transition-transform" />
              <span>Launch Live Workspace</span>
            </button>

            <button
              onClick={() => navigate('/login')}
              className="inline-flex items-center gap-2 px-6 py-4 rounded-full bg-white hover:bg-[#F2EAE3] text-[#312C29] text-xs font-bold tracking-wider uppercase border border-[#DED1C9] transition-all shadow-xs"
            >
              <span>Select Persona</span>
            </button>
          </div>

          <p className="text-[10px] text-[#7A736E] font-mono pt-2">
            Instant Demo • No Setup Required • DSCE Hackathon 2026
          </p>
        </div>
      </section>

      {/* ── 9. Mega-Footer (Noovotic Clean Editorial Design) ── */}
      <footer id="governance" className="bg-[#FAF6F2] border-t border-[#DED1C9] px-6 lg:px-12 py-16 text-xs text-[#7A736E]">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-10">
          {/* Col 1: Brand Info */}
          <div className="space-y-3 md:col-span-1">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#312C29] text-[#D9684C] flex items-center justify-center font-heading font-bold text-xs">
                <Sparkles className="w-4 h-4" />
              </div>
              <span className="font-heading font-bold text-base text-[#312C29]">
                Nirnaya<span className="text-[#D9684C]">.ai</span>
              </span>
            </div>
            <p className="text-[11px] text-[#5D5753] leading-relaxed">
              AI-driven workforce intelligence platform. A student project that explains why people may leave.
            </p>
            <div className="text-[10px] font-mono text-[#7A736E] pt-2">
              Team Curious Coders • DSCE Hackathon
            </div>
          </div>

          {/* Col 2: Platform Solutions */}
          <div className="space-y-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#312C29]">Core Engines</h4>
            <ul className="space-y-1.5 text-[11px] text-[#5D5753]">
              <li><Link to="/dashboard" className="hover:text-[#D9684C]">XGBoost Risk Dashboard</Link></li>
              <li><Link to="/teams" className="hover:text-[#D9684C]">10 Department Rollups</Link></li>
              <li><Link to="/policy" className="hover:text-[#D9684C]">Policy Q&A Intelligence</Link></li>
              <li><Link to="/onboarding" className="hover:text-[#D9684C]">Employee Onboarding Studio</Link></li>
              <li><Link to="/admin/employees" className="hover:text-[#D9684C]">Enterprise Directory CRUD</Link></li>
              <li><Link to="/model" className="hover:text-[#D9684C]">How the model works</Link></li>
            </ul>
          </div>

          {/* Col 3: Research & Stack */}
          <div className="space-y-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#312C29]">AI Architecture</h4>
            <ul className="space-y-1.5 text-[11px] text-[#5D5753]">
              <li>FastAPI Async REST Backend</li>
              <li>XGBoost Classifier + SHAP Explainer</li>
              <li>SQLAlchemy with SQLite or PostgreSQL</li>
              <li>React + Tailwind CSS</li>
              <li>Policy search: BM25 + a small local meaning model</li>
            </ul>
          </div>

          {/* Col 4: Hackathon Details */}
          <div className="space-y-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#312C29]">Institutional Host</h4>
            <p className="text-[11px] text-[#5D5753] leading-relaxed">
              Dayananda Sagar College of Engineering (DSCE), Bengaluru.<br />
              Theme: AI in Human Resources & Workforce Intelligence.
            </p>
            <div className="pt-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[#2E7D32] bg-[#E8F5E9] px-2.5 py-1 rounded-full border border-[#A5D6A7]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#2E7D32]"></span>
                Version 2.0
              </span>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto pt-10 mt-10 border-t border-[#DED1C9] flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px]">
          <span>© 2026 Nirnaya.ai. All rights reserved. Team Curious Coders. Photos: StockSnap (CC0). Hands: Michelangelo, public domain.</span>
          <div className="flex items-center gap-4 text-[#7A736E]">
            <Link to="/policy" className="hover:text-[#312C29]">Governing Handbooks</Link>
            <span>•</span>
            <Link to="/login" className="hover:text-[#312C29]">Persona Portal</Link>
            <span>•</span>
            <a href="https://noovotic.webflow.io/" target="_blank" rel="noopener noreferrer" className="hover:text-[#312C29] flex items-center gap-1">
              <span>Design Reference (Noovotic)</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default HomePage;

import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { DitherOrb } from '../components/DitherOrb';
import { LogoMark, Wordmark } from '../components/Brand';
import { useWebContainer } from '../context/WebContainerContext';

const SUGGESTIONS = [
  { label: 'Portfolio / Dark mode', prompt: 'A portfolio site with dark mode and smooth scroll' },
  { label: 'SaaS landing / Pricing', prompt: 'A SaaS landing page with pricing cards' },
  { label: 'Recipe blog / Search', prompt: 'A recipe blog with search and categories' },
  { label: 'Storefront / Cart', prompt: 'An e-commerce storefront with a cart' },
];

const STAGES = ['Describe', 'Generate', 'Install', 'Preview'];

const CAPABILITIES = [
  {
    title: 'Instant Generation',
    short: 'Instant generation',
    tags: 'GPT-4o · SSE · Artifacts',
    body: "Describe an app and watch files stream in as they're written. The project mounts and installs while generation is still running.",
  },
  {
    title: 'Full Source Code',
    short: 'Source code',
    tags: 'Monaco · File tree · TS',
    body: 'Every file is real and editable. Browse the tree, inspect any file in a Monaco editor and take the code with you.',
  },
  {
    title: 'Live Preview',
    short: 'Live preview',
    tags: 'WebContainers · Vite · npm',
    body: 'Projects install and run in a WebContainer — a full Node runtime inside your browser tab. No servers, no setup.',
  },
  {
    title: 'Iterative Chat',
    short: 'Iterative chat',
    tags: 'Follow-ups · Context-aware',
    body: 'Ask for changes in plain language. Follow-ups see the current files, so edits land exactly where they belong.',
  },
  {
    title: 'Zero Setup',
    short: 'Zero setup',
    tags: 'Browser-native',
    body: 'Nothing to install. Node, npm and the dev server all run in the browser — open the page and start building.',
  },
];

const num = (i: number) => String(i + 1).padStart(2, '0');

export function Home() {
  const [prompt, setPrompt] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const navigate = useNavigate();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const runtimeReady = useWebContainer() !== null;
  const canSubmit = prompt.trim().length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (canSubmit) {
      navigate('/builder', { state: { prompt } });
    }
  };

  const handleSuggestion = (text: string) => {
    setPrompt(text);
    textareaRef.current?.focus();
  };

  const focusPrompt = () => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.scrollIntoView({ block: 'center' });
    textarea.focus({ preventScroll: true });
  };

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-base)' }}>
      {/* ─── Hero ─────────────────────────────────────────────── */}
      <section id="top" className="relative overflow-hidden flex flex-col min-h-[100svh]">
        <DitherOrb placement={{ x: 0.855, y: 0.587, r: 0.229 }} mobilePlacement={{ x: 0.95, y: 0.14, r: 0.5 }} />
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{ background: 'linear-gradient(90deg, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.55) 45%, rgba(0,0,0,0) 68%)' }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-40 pointer-events-none"
          style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0), #000)' }}
        />
        {/* Phones: the orb sits behind the header, so fade it out before the copy and prompt. */}
        <div
          aria-hidden="true"
          className="md:hidden absolute inset-0 pointer-events-none"
          style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.85) 38%, #000 55%)' }}
        />

        <header className="relative z-10 h-[76px] flex-shrink-0 px-5 md:px-10 flex items-center justify-between border-b border-white/[0.08] bg-black/35">
          <a href="#top" className="flex items-center gap-3 text-white">
            <LogoMark size={30} />
            <Wordmark />
          </a>
          <nav className="hidden md:flex gap-8 text-sm text-white/80">
            <a href="#manifesto" className="hover:text-white transition-colors">Manifesto</a>
            <a href="#capabilities" className="hover:text-white transition-colors">Capabilities</a>
          </nav>
          <div className="flex items-center gap-7">
            <div className="hidden sm:flex flex-col gap-1.5 w-[120px]" title="In-browser Node runtime (WebContainer)">
              <div className="flex justify-between font-mono text-[8px] tracking-[0.24em] text-white/60">
                <span>RUNTIME</span>
                <span className={runtimeReady ? 'text-white' : ''}>{runtimeReady ? 'ONLINE' : 'BOOTING'}</span>
              </div>
              <div className={`h-px transition-colors duration-500 ${runtimeReady ? 'bg-white/50' : 'bg-white/15'}`} />
            </div>
            <button
              type="button"
              onClick={focusPrompt}
              className="group flex items-center gap-2.5 bg-white text-black text-sm font-medium px-[18px] py-3 hover:bg-white/85 transition-colors"
            >
              Start Building
              <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:-translate-y-px group-hover:translate-x-px" strokeWidth={2} />
            </button>
          </div>
        </header>

        <div className="relative flex-1 flex flex-col justify-center px-5 md:px-10 pt-14 pb-16 md:pb-20">
          <h1
            className="uppercase fade-up"
            style={{ fontSize: 'clamp(2.5rem, 11.2vw, 10.75rem)', lineHeight: 0.87 }}
          >
            <span className="block font-extralight" style={{ letterSpacing: '-0.045em' }}>Describe it.</span>
            <span className="block font-extrabold" style={{ letterSpacing: '-0.05em' }}>Ship it.</span>
          </h1>

          <p className="fade-up fade-up-delay-1 mt-8 md:mt-11 max-w-[640px] font-mono uppercase text-[11px] md:text-[13px] leading-[1.7] tracking-[0.16em] text-white/75">
            AI app builder. Describe an app — we generate the code, install it and run it live, entirely in your browser.
          </p>

          <form onSubmit={handleSubmit} className="fade-up fade-up-delay-2 mt-8 md:mt-10 w-full max-w-[920px]">
            <div
              className="max-w-[780px] transition-colors duration-200"
              style={{
                border: `1px solid ${isFocused ? 'var(--border-strong)' : 'var(--border-active)'}`,
                background: 'rgba(0,0,0,0.6)',
                backdropFilter: 'blur(6px)',
              }}
            >
              <div className="h-10 px-4 md:px-[18px] flex items-center justify-between border-b border-white/[0.12]">
                <span className="label-mono text-white/45">Prompt / 001</span>
                <span className="label-mono text-white/45">React · Node</span>
              </div>
              <textarea
                ref={textareaRef}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleSubmit(e);
                }}
                placeholder="Describe the app you want to build…"
                aria-label="Describe the app you want to build"
                rows={3}
                className="block w-full resize-none bg-transparent outline-none px-4 md:px-[18px] py-5 text-lg md:text-[22px] font-light leading-[1.4] text-white placeholder:text-white/40"
              />
              <div className="h-[60px] flex items-stretch justify-between border-t border-white/[0.12]">
                <span className="hidden sm:flex items-center px-[18px] label-mono text-white/45">⌘ + Enter to generate</span>
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="group ml-auto flex items-stretch border-l border-white/25 disabled:cursor-not-allowed"
                >
                  <span className={`flex items-center px-6 text-[15px] font-medium transition-colors ${canSubmit ? 'text-white' : 'text-white/40'}`}>
                    Generate
                  </span>
                  <span
                    className={`w-[60px] flex items-center justify-center transition-colors ${canSubmit ? 'bg-white' : 'border-l border-white/[0.08]'}`}
                  >
                    <ArrowUpRight
                      className="w-[18px] h-[18px] transition-transform duration-200 group-enabled:group-hover:-translate-y-0.5 group-enabled:group-hover:translate-x-0.5"
                      strokeWidth={1.6}
                      color={canSubmit ? '#000' : 'rgba(255,255,255,0.4)'}
                    />
                  </span>
                </button>
              </div>
            </div>

            <div className="mt-[18px] flex flex-wrap items-center gap-2.5">
              <span className="label-mono text-white/45 mr-1.5 whitespace-nowrap">Try —</span>
              {SUGGESTIONS.map((s) => (
                <button
                  type="button"
                  key={s.label}
                  onClick={() => handleSuggestion(s.prompt)}
                  className="label-mono tracking-[0.2em] px-3 py-[9px] border border-white/15 bg-black/40 text-white/75 hover:text-white hover:border-white/50 transition-colors"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </form>
        </div>
      </section>

      {/* ─── Manifesto ────────────────────────────────────────── */}
      <section id="manifesto" className="px-5 md:px-10 py-24 md:py-36">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <span className="label-mono text-white/45">Manifesto</span>
            <span className="h-px w-[120px] md:w-[180px] bg-white/20" />
          </div>
          <ol className="flex flex-wrap gap-x-9 gap-y-3">
            {STAGES.map((stage, i) => (
              <li key={stage} className="flex items-center gap-3">
                <span className={`block h-px w-7 ${i === 0 ? 'bg-white' : 'bg-white/35'}`} />
                <span className={`label-mono ${i === 0 ? 'text-white' : 'text-white/45'}`}>{stage}</span>
              </li>
            ))}
          </ol>
        </div>
        <p
          className="mt-12 md:mt-16 max-w-[1340px] uppercase font-extralight text-white/50"
          style={{ fontSize: 'clamp(2rem, 5.55vw, 5rem)', lineHeight: 1.05, letterSpacing: '-0.025em' }}
        >
          Software starts with <b className="font-bold text-white">a sentence.</b> We turn plain-language ideas into{' '}
          <b className="font-bold text-white">real, running code</b> — files, dependencies and a{' '}
          <b className="font-bold text-white">live preview</b>, in seconds.
        </p>
      </section>

      <Capabilities />

      {/* ─── Closing CTA ──────────────────────────────────────── */}
      <section className="relative overflow-hidden h-[560px] md:h-[600px]">
        {/* A huge orb sitting below the section: only its lit horizon shows. */}
        <DitherOrb placement={{ x: 0.5, y: 2.03, r: 0.8 }} mobilePlacement={{ x: 0.5, y: 1.4, r: 0.8 }} />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-32 pointer-events-none"
          style={{ background: 'linear-gradient(180deg, #000, rgba(0,0,0,0))' }}
        />
        <div className="relative h-full px-5 md:px-10 pb-24 md:pb-28 flex flex-col md:flex-row md:items-center justify-center md:justify-between gap-10">
          <h2 style={{ fontSize: 'clamp(2.75rem, 6.7vw, 6rem)', lineHeight: 1.04, letterSpacing: '-0.035em' }}>
            <span className="block font-light">Bring an idea.</span>
            <span className="block font-bold">Let's ship it.</span>
          </h2>
          <div className="w-full md:w-[420px]">
            <p className="text-[15px] leading-6 text-white/80">
              Portfolios, dashboards, storefronts, internal tools. Describe it in a sentence — get running code and a live
              preview in seconds.
            </p>
            <button
              type="button"
              onClick={focusPrompt}
              className="group mt-8 w-full h-[72px] flex items-stretch justify-between border border-white/45 bg-black/35 hover:border-white transition-colors"
            >
              <span className="flex items-center px-6 text-[17px] font-medium">Start building</span>
              <span className="w-[72px] bg-white flex items-center justify-center">
                <ArrowUpRight
                  className="w-5 h-5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  strokeWidth={1.6}
                  color="#000"
                />
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* ─── Footer ───────────────────────────────────────────── */}
      <footer className="relative overflow-hidden border-t border-white/[0.12]">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[300px_280px_1fr_340px]">
          <FooterColumn label="01 / Product">
            <a href="#manifesto" className="hover:text-white transition-colors">Manifesto ↗</a>
            <a href="#capabilities" className="hover:text-white transition-colors">Capabilities ↗</a>
            <button type="button" onClick={focusPrompt} className="text-left uppercase hover:text-white transition-colors">
              Start building ↗
            </button>
          </FooterColumn>
          <FooterColumn label="02 / Runtime">
            <span>React · Vite</span>
            <span>Node in the browser</span>
            <span>WebContainers</span>
            <span>GPT-4o</span>
          </FooterColumn>
          <div className="px-5 md:px-10 py-9 border-b lg:border-b-0 lg:border-r border-white/10">
            <span className="label-mono text-white/45">03 / Previewly</span>
            <div className="mt-7 flex items-center gap-3 text-white">
              <LogoMark size={30} />
              <Wordmark />
            </div>
            <p className="mt-5 text-2xl leading-[30px] font-light">
              Prompt to <b className="font-semibold">Production.</b>
            </p>
            <p className="mt-4 max-w-[400px] text-sm leading-[22px] text-white/60">
              An AI app builder that writes, installs and runs full projects in your browser. No local setup, no servers
              to manage.
            </p>
          </div>
          <FooterColumn label="04 / Record" last>
            <span>© {new Date().getFullYear()} Previewly</span>
            <a href="#top" className="hover:text-white transition-colors">Back to top ↑</a>
          </FooterColumn>
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none select-none whitespace-nowrap font-extrabold leading-none text-white/[0.045] px-5 md:px-8 -mb-[0.18em] pt-10"
          style={{ fontSize: '17.4vw', letterSpacing: '-0.05em' }}
        >
          PREVIEWLY
        </div>
      </footer>
    </div>
  );
}

function FooterColumn({ label, last, children }: { label: string; last?: boolean; children: React.ReactNode }) {
  return (
    <div className={`px-5 md:px-10 py-9 border-white/10 ${last ? '' : 'border-b lg:border-b-0 lg:border-r'}`}>
      <span className="label-mono text-white/45">{label}</span>
      <div className="mt-7 flex flex-col items-start gap-5 font-mono text-[11px] leading-4 tracking-[0.2em] uppercase text-white/85">
        {children}
      </div>
    </div>
  );
}

function Capabilities() {
  const [active, setActive] = useState(0);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);

  const select = (i: number) => {
    setActive(i);
    cardRefs.current[i]?.scrollIntoView({ block: 'nearest', inline: 'start' });
  };

  return (
    <section id="capabilities" className="px-5 md:px-10 py-24 md:py-32 border-t border-white/[0.08]">
      <div className="flex items-center gap-4">
        <span className="label-mono text-white/45">01 / Capabilities</span>
        <span className="h-px w-[160px] md:w-[300px] bg-white/20" />
      </div>
      <h2 className="mt-6 uppercase" style={{ fontSize: 'clamp(2.75rem, 8.6vw, 7.75rem)', lineHeight: 0.9, letterSpacing: '-0.045em' }}>
        <span className="block font-extralight">Engineered for</span>
        <span className="block font-extrabold">Speed.</span>
      </h2>

      <div className="mt-12 md:mt-16 -mx-5 md:-mx-10 px-5 md:px-10 flex gap-6 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-px-5 md:scroll-px-10">
        {CAPABILITIES.map((c, i) => {
          const on = active === i;
          return (
            <article
              key={c.title}
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
              onMouseEnter={() => setActive(i)}
              className="relative shrink-0 snap-start w-[85vw] sm:w-[437px] h-[380px] sm:h-[400px] p-[26px] overflow-hidden border transition-colors duration-300"
              style={{
                borderColor: on ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.12)',
                background: on ? '#0a0a0a' : '#060606',
              }}
            >
              <div className="flex justify-between gap-4">
                <span className={`label-mono ${on ? 'text-white' : 'text-white/45'}`}>{num(i)}</span>
                <span className={`label-mono text-[9px] text-right ${on ? 'text-white/70' : 'text-white/45'}`}>{c.tags}</span>
              </div>
              <h3
                className="mt-20 sm:mt-[104px] text-[34px] sm:text-[40px] leading-[1.1] font-light tracking-[-0.02em] transition-colors duration-300"
                style={{ color: on ? '#fff' : 'rgba(255,255,255,0.45)' }}
              >
                {c.title}
              </h3>
              <p className="mt-4 max-w-[330px] text-[15px] leading-[23px] text-white/70">{c.body}</p>
              <span
                aria-hidden="true"
                className="absolute right-[22px] -bottom-[18px] text-[168px] leading-[168px] font-thin tracking-[-0.04em] text-white/[0.09] select-none"
              >
                {num(i)}
              </span>
            </article>
          );
        })}
      </div>

      <div className="mt-10 relative grid grid-cols-5 border-t border-white/[0.12]">
        <span
          aria-hidden="true"
          className="absolute -top-px h-px w-1/5 bg-white transition-transform duration-500"
          style={{ transform: `translateX(${active * 100}%)` }}
        />
        {CAPABILITIES.map((c, i) => (
          <button
            type="button"
            key={c.title}
            onClick={() => select(i)}
            aria-pressed={active === i}
            className={`pt-[18px] text-left label-mono whitespace-nowrap transition-colors ${
              active === i ? 'text-white' : 'text-white/45 hover:text-white/80'
            }`}
          >
            {num(i)}
            <span className="hidden md:inline"> {c.short}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

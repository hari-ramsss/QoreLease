import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { OnThisPage, type Section } from "@/components/uibrik/on-this-page/on-this-page";
import { HeroSprint } from "@/components/HeroSprint";
import { ProblemSection, RolesSection, EvidenceSection } from "@/components/LandingSections";
import { CrossVMStage } from "@/components/CrossVMStage";
import type { ProviderOffer, WorkspaceTab } from "@/types/qorelease";

const OVERVIEW_SECTIONS: readonly Section[] = [
  { id: "overview-intro", title: "Introduction" },
  { id: "overview-problem", title: "Why Cross-VM" },
  { id: "overview-architecture", title: "Dual-VM Execution" },
  { id: "overview-workspaces", title: "Workspaces" },
  { id: "overview-diana", title: "Live on Diana 9800" },
];

const SCROLL_OFFSET = 128;

interface OverviewStageProps {
  offers: ProviderOffer[];
  onSelectOfferForBooking: (offer: ProviderOffer) => void;
  onExploreCrossVm: () => void;
  onNavigate: (tab: WorkspaceTab) => void;
}

export function OverviewStage({
  offers,
  onSelectOfferForBooking,
  onExploreCrossVm,
  onNavigate,
}: OverviewStageProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    let raf = 0;

    const computeActive = () => {
      raf = 0;
      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (atBottom) {
        setActiveIdx(OVERVIEW_SECTIONS.length - 1);
        return;
      }
      let next = 0;
      for (let i = 0; i < OVERVIEW_SECTIONS.length; i++) {
        const el = document.getElementById(OVERVIEW_SECTIONS[i].id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= SCROLL_OFFSET) {
          next = i;
        }
      }
      setActiveIdx(next);
    };

    const onScrollOrResize = () => {
      if (!raf) raf = window.requestAnimationFrame(computeActive);
    };

    computeActive();
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  const jumpToSection = useCallback(
    (id: string) => {
      const el = document.getElementById(id);
      if (!el) return;
      const top = Math.max(0, window.scrollY + el.getBoundingClientRect().top - SCROLL_OFFSET + 8);
      window.scrollTo({ top, behavior: reduceMotion ? "auto" : "smooth" });
    },
    [reduceMotion]
  );

  const activeSection = OVERVIEW_SECTIONS[activeIdx] ?? OVERVIEW_SECTIONS[0];

  return (
    <div className="relative">
      {/* Mobile / Small-Tablet Compact Section Bar */}
      <nav
        aria-label="Overview sections"
        className="sticky top-[57px] z-20 flex items-center gap-1.5 overflow-x-auto border-b border-border/60 bg-background/75 px-4 py-2.5 backdrop-blur-md md:hidden"
      >
        {OVERVIEW_SECTIONS.map((s, idx) => {
          const isCurrent = idx === activeIdx;
          return (
            <button
              key={s.id}
              type="button"
              aria-current={isCurrent ? "location" : undefined}
              onClick={() => jumpToSection(s.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                isCurrent
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              {s.title}
            </button>
          );
        })}
      </nav>

      {/* Pinned Two-Column Presentation Stage */}
      <div className="sticky top-[64px] z-10 flex min-h-[calc(100svh-64px)] items-center py-6 md:py-8">
        <div className="wrap flex w-full items-center gap-8 lg:gap-12">
          {/* Left Column (22-26%): Integrated Uibrik OnThisPage */}
          <aside
            aria-label="On this page"
            className="hidden w-[210px] shrink-0 md:block lg:w-[240px]"
          >
            <OnThisPage
              sections={OVERVIEW_SECTIONS}
              label="On this page"
              offset={SCROLL_OFFSET}
            />
            <div className="mt-6 flex items-center gap-2 pl-5 font-mono text-[11px] tracking-wider text-muted-foreground">
              <span>0{activeIdx + 1}</span>
              <span>/</span>
              <span>0{OVERVIEW_SECTIONS.length}</span>
              <span className="ml-1 truncate opacity-75">· Scroll to advance</span>
            </div>
          </aside>

          {/* Right Column (74-78%): Animated Content Presentation Stage */}
          <div className="min-w-0 flex-1 [&_.screen-band]:border-b-0 [&_.screen-band]:py-2 [&_.wrap]:px-0">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeSection.id}
                initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -18 }}
                transition={{
                  duration: reduceMotion ? 0 : 0.38,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                {activeIdx === 0 && (
                  <HeroSprint
                    offers={offers}
                    onSelectOfferForBooking={onSelectOfferForBooking}
                    onExploreCrossVm={onExploreCrossVm}
                  />
                )}
                {activeIdx === 1 && <ProblemSection />}
                {activeIdx === 2 && <CrossVMStage />}
                {activeIdx === 3 && <RolesSection onNavigate={onNavigate} />}
                {activeIdx === 4 && <EvidenceSection onNavigate={onNavigate} />}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Scroll Progression Sentinel Track (drives window scroll + OnThisPage + activeIdx) */}
      <div
        aria-hidden
        className="pointer-events-none relative -mt-[calc(100svh-64px)] select-none"
      >
        {OVERVIEW_SECTIONS.map((s, idx) => (
          <div
            key={s.id}
            id={s.id}
            className={idx === OVERVIEW_SECTIONS.length - 1 ? "h-[92svh]" : "h-[86svh]"}
          />
        ))}
      </div>
    </div>
  );
}

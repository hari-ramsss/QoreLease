import { useCallback, useState } from "react";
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

  const handleActiveChange = useCallback((index: number) => {
    setActiveIdx(index);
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
      {/* Mobile Compact Section Bar */}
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

      {/* Pinned Two-Column Presentation Stage: <=200px nav + 24px gap + ~896px content */}
      <div className="sticky top-[64px] z-10 flex min-h-[calc(100svh-64px)] items-center py-3 md:py-4">
        <div className="wrap grid w-full grid-cols-1 items-center md:grid-cols-[172px_minmax(0,1fr)] md:gap-5 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-6">
          {/* Left Column (Quiet Orientation Rail, <=20% width) */}
          <aside
            aria-label="Overview navigation"
            className="hidden md:block"
          >
            <OnThisPage
              sections={OVERVIEW_SECTIONS}
              label="On this page"
              showLabel={false}
              offset={SCROLL_OFFSET}
              onActiveChange={handleActiveChange}
            />
            <div className="mt-5 flex items-center gap-1.5 pl-5 font-mono text-[11px] tracking-wider text-muted-foreground">
              <span>0{activeIdx + 1}</span>
              <span>/</span>
              <span>0{OVERVIEW_SECTIONS.length}</span>
            </div>
          </aside>

          {/* Right Column (Presentation Canvas, ~80% width) */}
          <div className="overview-stage min-w-0">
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
                    variant="presentation"
                    offers={offers}
                    onSelectOfferForBooking={onSelectOfferForBooking}
                    onExploreCrossVm={onExploreCrossVm}
                  />
                )}
                {activeIdx === 1 && <ProblemSection variant="presentation" />}
                {activeIdx === 2 && <CrossVMStage variant="presentation" />}
                {activeIdx === 3 && (
                  <RolesSection variant="presentation" onNavigate={onNavigate} />
                )}
                {activeIdx === 4 && (
                  <EvidenceSection variant="presentation" onNavigate={onNavigate} />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Scroll Progression Sentinel Track (single source of truth for OnThisPage + activeIdx) */}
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

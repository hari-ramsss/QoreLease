import { motion } from "motion/react";

interface ThemeToggleProps {
  isDark: boolean;
  onToggle: () => void;
}

export function ThemeToggle({ isDark, onToggle }: ThemeToggleProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="relative grid size-9 place-items-center rounded-lg border border-border bg-white text-slate-700 shadow-xs transition-colors hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
    >
      <motion.svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        initial={false}
        animate={{ rotate: isDark ? 180 : 0, scale: isDark ? 0.96 : 1 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      >
        {isDark ? (
          <g>
            <circle cx="12" cy="12" r="4.5" fill="currentColor" />
            <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="12" y1="2.5" x2="12" y2="4.5" />
              <line x1="12" y1="19.5" x2="12" y2="21.5" />
              <line x1="2.5" y1="12" x2="4.5" y2="12" />
              <line x1="19.5" y1="12" x2="21.5" y2="12" />
              <line x1="5.3" y1="5.3" x2="6.7" y2="6.7" />
              <line x1="17.3" y1="17.3" x2="18.7" y2="18.7" />
              <line x1="18.7" y1="5.3" x2="17.3" y2="6.7" />
              <line x1="6.7" y1="17.3" x2="5.3" y2="18.7" />
            </g>
          </g>
        ) : (
          <path
            d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
            fill="#334155"
            stroke="#334155"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </motion.svg>
    </button>
  );
}

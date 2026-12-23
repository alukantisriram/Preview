import { memo } from 'react';
import { Step } from '../types';

interface StepsListProps {
  steps: Step[];
  currentStep: number;
  onStepClick: (stepId: number) => void;
}

function StatusIcon({ status }: { status: Step['status'] }) {
  if (status === 'completed') {
    return (
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-label="Completed">
        <path d="M2.5 6.2 5 8.5l4.5-5" stroke="currentColor" strokeWidth="1.3" />
      </svg>
    );
  }
  if (status === 'in-progress') {
    return (
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" className="animate-spin" aria-label="In progress">
        <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.3" />
        <path d="M6 1.5a4.5 4.5 0 0 1 4.5 4.5" stroke="currentColor" strokeWidth="1.3" />
      </svg>
    );
  }
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-label="Pending">
      <rect x="2.5" y="2.5" width="7" height="7" stroke="currentColor" strokeOpacity="0.3" />
    </svg>
  );
}

export const StepsList = memo(function StepsList({ steps, currentStep, onStepClick }: StepsListProps) {
  const completed = steps.filter((step) => step.status === 'completed').length;
  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div>
      <div className="h-12 px-5 flex items-center justify-between border-b border-white/[0.08]">
        <span className="label-mono text-white/45">01 / Build steps</span>
        {steps.length > 0 && (
          <span className={`label-mono ${completed === steps.length ? 'text-white' : 'text-white/45'}`}>
            {pad(completed)} / {pad(steps.length)}
          </span>
        )}
      </div>
      <div>
        {steps.map((step, index) => {
          const isActive = currentStep === step.id;
          return (
            <button
              type="button"
              key={step.id}
              onClick={() => onStepClick(step.id)}
              className={`relative w-full min-h-[46px] px-5 py-3 flex items-start gap-3.5 text-left border-b border-white/[0.05] transition-colors duration-150 ${
                isActive ? 'bg-[var(--bg-elevated)]' : 'hover:bg-[var(--bg-hover)]'
              }`}
            >
              {isActive && <span className="absolute left-0 top-0 bottom-0 w-0.5 bg-white" />}
              <span className={`label-mono w-[18px] flex-shrink-0 pt-px ${isActive ? 'text-white' : 'text-white/45'}`}>
                {pad(index + 1)}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={`block text-[12.5px] leading-4 truncate ${isActive ? 'text-white' : 'text-white/70'}`}
                >
                  {step.title}
                </span>
                {isActive && step.description && (
                  <span className="block mt-1 text-xs leading-snug line-clamp-2 text-white/45">{step.description}</span>
                )}
              </span>
              <span className="flex-shrink-0 pt-0.5 text-white">
                <StatusIcon status={step.status} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
});

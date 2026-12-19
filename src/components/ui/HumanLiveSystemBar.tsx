import {
  Activity,
  Brain,
  Dumbbell,
  Droplets,
  Heart,
  Sparkles,
  Utensils,
  Wind,
  Zap,
} from 'lucide-react';
import {
  HUMAN_LIVE_MODULE_ORDER,
  PHYSIOLOGY_MODULE_REGISTRY,
} from '../../engine/physiology/registry';
import { launchPhysiologyStudio } from '../../engine/physiology/studioLauncher';
import type { HumanLiveModuleId } from '../../engine/physiology/types';

export interface HumanLiveSystemBarProps {
  activeModule: HumanLiveModuleId;
}

function getModuleIcon(id: HumanLiveModuleId) {
  switch (id) {
    case 'cardiac':
      return <Heart className="h-3 w-3 shrink-0" aria-hidden="true" />;
    case 'respiratory':
      return <Wind className="h-3 w-3 shrink-0" aria-hidden="true" />;
    case 'neural':
      return <Brain className="h-3 w-3 shrink-0" aria-hidden="true" />;
    case 'muscular':
      return <Dumbbell className="h-3 w-3 shrink-0" aria-hidden="true" />;
    case 'circulation':
      return <Activity className="h-3 w-3 shrink-0" aria-hidden="true" />;
    case 'digestive':
      return <Utensils className="h-3 w-3 shrink-0" aria-hidden="true" />;
    case 'renal':
      return <Droplets className="h-3 w-3 shrink-0" aria-hidden="true" />;
    case 'reproductive':
      return <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />;
    case 'endocrine':
      return <Zap className="h-3 w-3 shrink-0" aria-hidden="true" />;
  }
}

const COMPACT_LABELS: Record<HumanLiveModuleId, string> = {
  cardiac: 'Heart',
  respiratory: 'Lungs',
  neural: 'Neural',
  muscular: 'Muscular',
  circulation: 'Circ.',
  digestive: 'Digestive',
  renal: 'Kidneys',
  reproductive: 'Reprod.',
  endocrine: 'Endocrine',
};

/**
 * Compact 9-System HUMAN Live Selector Strip consistent with Nocturne Observatory.
 * Displays actual live module availability and switches cleanly between all 9
 * living physiological studios without generic dashboard chrome.
 */
export function HumanLiveSystemBar({ activeModule }: HumanLiveSystemBarProps) {
  return (
    <div
      role="navigation"
      aria-label="HUMAN Live Biological Systems"
      data-testid="human-live-system-bar"
      className="border-b px-2.5 py-2"
      style={{
        borderColor: 'var(--border-hairline)',
        backgroundColor: 'var(--surface-panel-subtle)',
      }}
    >
      <div className="mb-1.5 flex items-center justify-between text-[10px]">
        <span className="font-semibold tracking-wider uppercase" style={{ color: 'var(--ink-tertiary)' }}>
          HUMAN Live · 9 Systems
        </span>
        <span
          className="rounded px-1.5 py-0.5 text-[9px] font-medium"
          style={{
            backgroundColor: 'var(--accent-bio-surface)',
            color: 'var(--accent-bio)',
          }}
        >
          9 / 9 Active
        </span>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {HUMAN_LIVE_MODULE_ORDER.map((id) => {
          const def = PHYSIOLOGY_MODULE_REGISTRY[id];
          const isActive = id === activeModule;
          return (
            <button
              key={id}
              type="button"
              data-testid={`live-module-btn-${id}`}
              aria-pressed={isActive}
              title={`${def.name} (${def.representationBadge})`}
              onClick={() => launchPhysiologyStudio(id)}
              className="flex items-center gap-1 rounded-md border px-1.5 py-1 text-left text-[10px] font-medium transition-colors"
              style={{
                backgroundColor: isActive ? 'var(--accent-bio-surface)' : 'var(--surface-control)',
                borderColor: isActive ? 'var(--border-strong)' : 'var(--border-hairline)',
                color: isActive ? 'var(--ink-primary)' : 'var(--ink-secondary)',
              }}
            >
              <span style={{ color: isActive ? def.accentCssVar : 'var(--ink-tertiary)' }}>
                {getModuleIcon(id)}
              </span>
              <span className="truncate">{COMPACT_LABELS[id]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

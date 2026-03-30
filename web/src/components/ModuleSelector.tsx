import { AIModule } from '@bcba/shared';
import clsx from 'clsx';
import { MessageSquare, FileText, Search } from 'lucide-react';

const MODULES: { id: AIModule; label: string; icon: React.ElementType; description: string }[] = [
  { id: AIModule.CONSULTATION, label: 'Consultation', icon: MessageSquare, description: 'Evidence-based Q&A' },
  { id: AIModule.INTERVENTION_GENERATION, label: 'Intervention Generation', icon: FileText, description: 'Generate full BIP' },
  { id: AIModule.PLAN_REVIEW, label: 'Plan Review', icon: Search, description: 'Critique existing plan' },
];

interface ModuleSelectorProps {
  value: AIModule;
  onChange: (module: AIModule) => void;
  disabled?: boolean;
}

export function ModuleSelector({ value, onChange, disabled }: ModuleSelectorProps) {
  return (
    <div className="flex gap-1.5 flex-wrap">
      {MODULES.map(({ id, label, icon: Icon, description }) => (
        <button
          key={id}
          onClick={() => !disabled && onChange(id)}
          disabled={disabled}
          title={description}
          className={clsx(
            'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all border',
            value === id
              ? 'bg-blue-600/20 border-blue-500/40 text-blue-300'
              : 'bg-transparent border-slate-700 text-slate-400 hover:border-slate-600 hover:text-slate-300',
            disabled && 'opacity-50 cursor-not-allowed'
          )}
        >
          <Icon className="w-3.5 h-3.5 shrink-0" />
          {label}
        </button>
      ))}
    </div>
  );
}

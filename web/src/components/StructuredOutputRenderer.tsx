import { useState } from 'react';
import { ChevronDown, ChevronRight, AlertTriangle } from 'lucide-react';
import clsx from 'clsx';

const BIP_SECTIONS = [
  'BEHAVIOR SUMMARY','ANTECEDENT MODIFICATIONS','REPLACEMENT BEHAVIOR',
  'REINFORCEMENT STRATEGIES','CONSEQUENCE STRATEGIES','CRISIS PROTOCOL',
  'SUCCESS CRITERIA','MONITORING PLAN','FUNCTION-BASED RATIONALE','CLINICIAN REVIEW NOTE',
];

const PLAN_REVIEW_SECTIONS = [
  'PLAN SUMMARY','STRENGTHS','GAPS','FUNCTION ALIGNMENT',
  'ABA FIDELITY CONCERNS','RECOMMENDED REVISIONS','COMPLIANCE FLAGS',
];

const WARNING_SECTIONS = new Set([
  'COMPLIANCE FLAGS','CRISIS PROTOCOL','ABA FIDELITY CONCERNS',
]);

interface ParsedSection { title: string; content: string; isWarning: boolean; }

function parseStructured(text: string, headers: string[]): ParsedSection[] | null {
  const found = headers.filter((h) => text.includes(h));
  if (found.length < 3) return null;
  return found.map((header, i) => {
    const nextHeader = found[i + 1];
    const start = text.indexOf(header) + header.length;
    const end = nextHeader ? text.indexOf(nextHeader) : text.length;
    const content = text.slice(start, end).replace(/^[\s:*_\-]+/, '').trim();
    return { title: header, content, isWarning: WARNING_SECTIONS.has(header) };
  });
}

function SectionCard({ section, defaultOpen = false }: { section: ParsedSection; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const flagged = section.isWarning &&
    section.content.toLowerCase() !== 'none identified' &&
    section.content.trim().length > 2;

  return (
    <div className={clsx('border rounded-xl overflow-hidden', flagged ? 'border-amber-500/30' : 'border-slate-800')}>
      <button
        onClick={() => setOpen(!open)}
        className={clsx(
          'w-full flex items-center justify-between px-4 py-2.5 text-left transition-colors',
          flagged ? 'bg-amber-500/5 hover:bg-amber-500/10' : 'bg-slate-900 hover:bg-slate-800/60'
        )}
      >
        <div className="flex items-center gap-2">
          {flagged && <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
          <span className={clsx('text-xs font-semibold tracking-wide', flagged ? 'text-amber-300' : 'text-slate-300')}>
            {section.title}
          </span>
        </div>
        {open ? <ChevronDown className="w-3.5 h-3.5 text-slate-600 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-600 shrink-0" />}
      </button>
      {open && (
        <div className={clsx(
          'px-4 py-3 text-xs leading-relaxed border-t',
          flagged ? 'border-amber-500/20 bg-amber-500/5 text-amber-200' : 'border-slate-800 bg-slate-950 text-slate-300'
        )}>
          {section.content || <span className="text-slate-600 italic">No content.</span>}
        </div>
      )}
    </div>
  );
}

export function StructuredOutputRenderer({ text }: { text: string }) {
  const bipSections = parseStructured(text, BIP_SECTIONS);
  const reviewSections = parseStructured(text, PLAN_REVIEW_SECTIONS);
  const sections = bipSections ?? reviewSections;
  const mode = bipSections ? 'bip' : 'review';

  if (!sections) {
    return <div className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">{text}</div>;
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 mb-3">
        <span className={clsx('text-xs font-semibold px-2.5 py-0.5 rounded-full border',
          mode === 'bip'
            ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
            : 'bg-violet-500/10 text-violet-400 border-violet-500/20'
        )}>
          {mode === 'bip' ? 'Behavior Intervention Plan' : 'Plan Review'}
        </span>
        <span className="text-xs text-slate-500">{sections.length} sections</span>
      </div>
      {sections.map((s, i) => <SectionCard key={s.title} section={s} defaultOpen={i === 0} />)}
    </div>
  );
}

import { useState, FormEvent, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ShieldAlert, ChevronLeft, Info } from 'lucide-react';
import { clientsApi } from '../api';
import { AgeRange, ClientSetting } from '@bcba/shared';
import { AxiosError } from 'axios';

// Patterns that might suggest PII in an alias field
const PII_PATTERNS = [
  /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/, // dates like 01/15/2010
  /\b\d{4}-\d{2}-\d{2}\b/, // ISO dates
  /\b[A-Z][a-z]+ [A-Z][a-z]+\b/, // First Last name pattern
  /\b\d{3}-\d{2}-\d{4}\b/, // SSN pattern
  /\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/, // Phone pattern
];

const AGE_OPTIONS: { value: AgeRange; label: string }[] = [
  { value: 'AGE_0_5', label: '0–5 years' },
  { value: 'AGE_6_12', label: '6–12 years' },
  { value: 'AGE_13_17', label: '13–17 years' },
  { value: 'AGE_18_25', label: '18–25 years' },
  { value: 'AGE_26_PLUS', label: '26+ years' },
];

const SETTING_OPTIONS: { value: ClientSetting; label: string }[] = [
  { value: 'CLINIC', label: 'Clinic' },
  { value: 'SCHOOL', label: 'School' },
  { value: 'HOME', label: 'Home' },
  { value: 'COMMUNITY', label: 'Community' },
];

export function NewClientPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    alias: '',
    ageRange: '' as AgeRange | '',
    setting: '' as ClientSetting | '',
    diagnosisCodes: '',
  });
  const [aliasWarning, setAliasWarning] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Check alias for PII patterns
  useEffect(() => {
    if (!form.alias) { setAliasWarning(''); return; }
    const hasPii = PII_PATTERNS.some((pattern) => pattern.test(form.alias));
    if (hasPii) {
      setAliasWarning('This alias may contain identifying information (name, date, or ID). Please use a non-identifying case code instead.');
    } else {
      setAliasWarning('');
    }
  }, [form.alias]);

  const parseDiagnosisCodes = (raw: string): string[] =>
    raw.split(/[\s,]+/).map(s => s.trim().toUpperCase()).filter(Boolean);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.ageRange || !form.setting) return;
    setError('');
    setIsLoading(true);

    try {
      const client = await clientsApi.create({
        alias: form.alias,
        ageRange: form.ageRange,
        setting: form.setting,
        diagnosisCodes: parseDiagnosisCodes(form.diagnosisCodes),
      });
      navigate(`/clients/${client.id}`);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error: { message: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Failed to create client');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="p-8 max-w-2xl mx-auto">
      {/* Back */}
      <button onClick={() => navigate(-1)} className="btn-ghost mb-6 -ml-2 text-slate-400">
        <ChevronLeft className="w-4 h-4" />
        Back
      </button>

      <h1 className="text-2xl font-semibold text-white mb-2">New client</h1>
      <p className="text-slate-400 text-sm mb-8">Create a de-identified client record.</p>

      {/* Persistent PII warning banner */}
      <div className="flex items-start gap-3 p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl mb-6">
        <ShieldAlert className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-blue-300">Privacy notice — no PII allowed</p>
          <p className="text-sm text-blue-400/80 mt-0.5">
            Do not enter patient names, dates of birth, or any identifying information. Use a case alias or identifier only (e.g., "Case-042", "Blue-Jay", "Client-A").
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm mb-6">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="card">
        <div className="card-body">
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Alias */}
            <div>
              <label className="label">
                Case alias <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={form.alias}
                onChange={(e) => setForm({ ...form, alias: e.target.value })}
                className={`input ${aliasWarning ? 'input-error' : ''}`}
                placeholder="e.g., Case-042, Blue-Jay, Client-A"
                required
                maxLength={100}
              />
              {aliasWarning ? (
                <div className="flex items-start gap-1.5 mt-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-400">{aliasWarning}</p>
                </div>
              ) : (
                form.alias && (
                  <p className="mt-1.5 text-xs text-slate-500 flex items-center gap-1">
                    <Info className="w-3 h-3" />
                    No identifying information detected.
                  </p>
                )
              )}
            </div>

            {/* Age range */}
            <div>
              <label className="label">
                Age range <span className="text-red-400">*</span>
              </label>
              <select
                value={form.ageRange}
                onChange={(e) => setForm({ ...form, ageRange: e.target.value as AgeRange })}
                className="input"
                required
              >
                <option value="">Select age range...</option>
                {AGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            {/* Setting */}
            <div>
              <label className="label">
                Primary setting <span className="text-red-400">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                {SETTING_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setForm({ ...form, setting: opt.value })}
                    className={`px-4 py-2.5 rounded-lg border text-sm font-medium transition-all ${
                      form.setting === opt.value
                        ? 'bg-blue-600/20 border-blue-500/40 text-blue-300'
                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:border-slate-600 hover:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Diagnosis codes */}
            <div>
              <label className="label">Diagnosis codes (ICD-10)</label>
              <input
                type="text"
                value={form.diagnosisCodes}
                onChange={(e) => setForm({ ...form, diagnosisCodes: e.target.value })}
                className="input"
                placeholder="F84.0, F90.0"
              />
              <p className="mt-1.5 text-xs text-slate-500">
                Enter ICD-10 codes separated by commas. Do not enter diagnosis names or clinical notes here.
              </p>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="btn-secondary flex-1 justify-center"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary flex-1 justify-center"
                disabled={isLoading || !form.alias || !form.ageRange || !form.setting}
              >
                {isLoading ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Creating...
                  </span>
                ) : 'Create client'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

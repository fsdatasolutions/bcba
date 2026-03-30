import { useState, FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Brain, Eye, EyeOff, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AxiosError } from 'axios';

export function RegisterPage() {
  const [form, setForm] = useState({
    accountName: '',
    displayName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();

  const passwordStrength = (pw: string) => {
    if (pw.length === 0) return null;
    if (pw.length < 8) return 'weak';
    if (pw.length >= 12 && /[A-Z]/.test(pw) && /[0-9]/.test(pw)) return 'strong';
    return 'medium';
  };

  const strength = passwordStrength(form.password);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setIsLoading(true);
    try {
      await register({
        email: form.email,
        password: form.password,
        displayName: form.displayName,
        accountName: form.accountName,
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const axiosErr = err as AxiosError<{ error: { message: string } }>;
      setError(axiosErr.response?.data?.error?.message || 'Registration failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-8">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center">
            <Brain className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="text-white font-semibold">BCBA Copilot</p>
            <p className="text-xs text-slate-500">Register your organization</p>
          </div>
        </div>

        <div className="card">
          <div className="card-body">
            <h1 className="text-xl font-semibold text-white mb-1">Create your workspace</h1>
            <p className="text-slate-400 text-sm mb-6">You'll be set up as the account administrator.</p>

            {error && (
              <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm mb-4">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label">Organization name</label>
                <input
                  type="text"
                  value={form.accountName}
                  onChange={(e) => setForm({ ...form, accountName: e.target.value })}
                  className="input"
                  placeholder="Sunrise ABA Clinic"
                  required
                />
              </div>
              <div>
                <label className="label">Your name</label>
                <input
                  type="text"
                  value={form.displayName}
                  onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                  className="input"
                  placeholder="Dr. Jane Smith, BCBA"
                  required
                />
              </div>
              <div>
                <label className="label">Email address</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="input"
                  placeholder="jane@sunriseaba.com"
                  required
                />
              </div>
              <div>
                <label className="label">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="input pr-10"
                    placeholder="••••••••"
                    required
                    minLength={8}
                  />
                  <button type="button" onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300">
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {strength && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="flex gap-1">
                      {['weak', 'medium', 'strong'].map((level, i) => (
                        <div key={level} className={`h-1 w-8 rounded-full transition-colors ${
                          strength === 'weak' && i === 0 ? 'bg-red-500' :
                          strength === 'medium' && i <= 1 ? 'bg-yellow-500' :
                          strength === 'strong' ? 'bg-emerald-500' : 'bg-slate-700'
                        }`} />
                      ))}
                    </div>
                    <span className={`text-xs ${
                      strength === 'weak' ? 'text-red-400' :
                      strength === 'medium' ? 'text-yellow-400' : 'text-emerald-400'
                    }`}>{strength}</span>
                  </div>
                )}
              </div>
              <div>
                <label className="label">Confirm password</label>
                <input
                  type="password"
                  value={form.confirmPassword}
                  onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                  className={`input ${form.confirmPassword && form.password !== form.confirmPassword ? 'input-error' : ''}`}
                  placeholder="••••••••"
                  required
                />
                {form.confirmPassword && form.password === form.confirmPassword && (
                  <p className="mt-1 text-xs text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Passwords match
                  </p>
                )}
              </div>

              <div className="pt-1">
                <p className="text-xs text-slate-500 mb-3">
                  By registering, you agree to our Terms of Service. A Business Associate Agreement (BAA) must be signed before creating client records.
                </p>
                <button type="submit" className="btn-primary w-full justify-center py-2.5" disabled={isLoading}>
                  {isLoading ? (
                    <span className="flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Creating workspace...
                    </span>
                  ) : 'Create workspace'}
                </button>
              </div>
            </form>
          </div>
        </div>

        <p className="mt-4 text-center text-sm text-slate-500">
          Already have an account?{' '}
          <Link to="/login" className="text-blue-400 hover:text-blue-300">Sign in</Link>
        </p>
      </div>
    </div>
  );
}

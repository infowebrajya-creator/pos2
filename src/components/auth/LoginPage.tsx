import React, { useState } from 'react';
import { Eye, EyeOff, AlertCircle } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';

interface LoginPageProps {
  onOpenSupport?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = () => {
  const { login } = useAuthStore();
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsLoading(true);

    try {
      const res = await login(loginId, password, true);
      if (!res.success) {
        setErrorMsg(res.message || 'Invalid login ID or password');
      }
    } catch {
      setErrorMsg('Unable to sign in');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F4EE] flex items-center justify-center p-4 font-sans text-[#1F1B16]">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-2xl p-6 shadow-[0_8px_24px_rgba(0,0,0,0.05)] space-y-5"
      >
        <div>
          <h1 className="text-lg font-semibold text-[#1F1B16]">Sign in</h1>
          <p className="text-[13px] text-[#7B7266] mt-0.5">Enter your login ID and password</p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-[12px] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label htmlFor="pos-login-id" className="block text-[12px] font-medium text-[#5E554A] mb-1.5">
              Login ID
            </label>
            <input
              id="pos-login-id"
              type="text"
              autoFocus
              required
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              placeholder="Enter login ID"
              className="w-full h-10 px-3 bg-[#F7F4EE] border border-[#1F1B16]/12 rounded-lg text-[14px] text-[#1F1B16] placeholder-[#7B7266] focus:outline-none focus:border-[#1F1B16]/35 focus:bg-white transition-colors"
            />
          </div>

          <div>
            <label htmlFor="pos-login-password" className="block text-[12px] font-medium text-[#5E554A] mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                id="pos-login-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full h-10 pl-3 pr-10 bg-[#F7F4EE] border border-[#1F1B16]/12 rounded-lg text-[14px] text-[#1F1B16] placeholder-[#7B7266] focus:outline-none focus:border-[#1F1B16]/35 focus:bg-white transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#7B7266] hover:text-[#1F1B16] cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" strokeWidth={1.5} /> : <Eye className="w-4 h-4" strokeWidth={1.5} />}
              </button>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full h-10 bg-[#1F1B16] hover:bg-[#332D26] disabled:opacity-50 text-[#F7F4EE] rounded-lg text-[14px] font-medium cursor-pointer transition-colors"
        >
          {isLoading ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </div>
  );
};

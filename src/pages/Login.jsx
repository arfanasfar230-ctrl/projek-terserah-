import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supabase, isConfigured } from '../lib/supabase';
import { GraduationCap, Eye, EyeOff, Mail, Lock, LogIn, ArrowRight } from 'lucide-react';

export default function Login() {
  const { login } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  const {
    register,
    handleSubmit,
    formState: { errors }
  } = useForm({
    defaultValues: {
      email: '',
      password: ''
    }
  });

  const redirectPath = location.state?.from?.pathname;

  const onSubmit = async (data) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const response = await login(data.email, data.password);
      
      // Fetch the role from the public.users database table to route accordingly
      const authId = response.user.id;
      const { data: profileData } = await supabase
        .from('users')
        .select('role')
        .eq('auth_id', authId)
        .single();

      const targetRole = profileData?.role || 'siswa';
      
      if (redirectPath) {
        navigate(redirectPath, { replace: true });
      } else if (targetRole === 'admin') {
        navigate('/admin', { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      console.error(err);
      if (err.message?.toLowerCase().includes('email not confirmed')) {
        setErrorMsg('Email belum dikonfirmasi! Silakan nonaktifkan "Confirm Email" di dashboard Supabase Anda (Authentication -> Providers -> Email -> matikan saklar "Confirm Email") agar akun siswa langsung aktif setelah terdaftar.');
      } else {
        setErrorMsg(err.message || 'Login gagal. Periksa kembali email dan password Anda.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4 py-12">
      <div className="absolute inset-0 bg-radial-gradient from-indigo-500/10 via-transparent to-transparent pointer-events-none"></div>

      <div className="w-full max-w-md animate-fade-in">
        {/* Logo Header */}
        <div className="text-center mb-8">
          <div className="inline-flex bg-gradient-to-tr from-indigo-500 to-purple-500 p-4 rounded-2xl shadow-xl shadow-indigo-500/20 mb-4 hover:scale-105 transition-transform">
            <GraduationCap className="h-8 w-8 text-white" />
          </div>
          <h2 className="text-3xl font-extrabold tracking-tight text-white">Selamat Datang</h2>
          <p className="mt-2 text-sm text-slate-400">
            Masuk ke portal PPDB Online untuk melanjutkan pendaftaran
          </p>
        </div>

        {/* Card Panel */}
        <div className="glass-panel rounded-3xl p-8 shadow-2xl relative overflow-hidden">
          {!isConfigured && (
            <div className="mb-6 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs leading-relaxed">
              <p className="font-bold mb-1">⚠️ Supabase Belum Terkoneksi</p>
              <p>Silakan edit file <code className="bg-slate-900 px-1 py-0.5 rounded text-white font-mono">.env</code> di root folder project Anda, lalu ganti <code className="bg-slate-900 px-1.5 py-0.5 rounded text-white font-mono">VITE_SUPABASE_URL</code> dan <code className="bg-slate-900 px-1.5 py-0.5 rounded text-white font-mono">VITE_SUPABASE_ANON_KEY</code> dengan kredensial project Supabase Anda.</p>
            </div>
          )}

          {errorMsg && (
            <div className="mb-6 p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm animate-pulse">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            {/* Email Address */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Alamat Email
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500">
                  <Mail className="h-5 w-5" />
                </span>
                <input
                  type="email"
                  placeholder="name@example.com"
                  className={`w-full pl-11 pr-4 py-3 bg-slate-900/60 border ${
                    errors.email ? 'border-rose-500/50' : 'border-slate-800'
                  } rounded-xl text-sm placeholder-slate-500 focus:outline-none focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/80 transition-all text-white`}
                  {...register('email', {
                    required: 'Email wajib diisi',
                    pattern: {
                      value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                      message: 'Format email tidak valid'
                    }
                  })}
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs text-rose-400">{errors.email.message}</p>
              )}
            </div>

            {/* Password */}
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Kata Sandi
                </label>
              </div>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500">
                  <Lock className="h-5 w-5" />
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Masukkan kata sandi"
                  className={`w-full pl-11 pr-11 py-3 bg-slate-900/60 border ${
                    errors.password ? 'border-rose-500/50' : 'border-slate-800'
                  } rounded-xl text-sm placeholder-slate-500 focus:outline-none focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/80 transition-all text-white`}
                  {...register('password', {
                    required: 'Kata sandi wajib diisi'
                  })}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-500 hover:text-indigo-400 transition-colors"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-rose-400">{errors.password.message}</p>
              )}
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center space-x-2 py-3 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 disabled:bg-indigo-600/50 text-white font-semibold rounded-xl text-sm transition-all shadow-lg hover:shadow-indigo-500/20 cursor-pointer disabled:cursor-not-allowed group mt-2"
            >
              <span>{loading ? 'Masuk...' : 'Masuk'}</span>
              {!loading && <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />}
            </button>
          </form>
        </div>

        {/* Redirect */}
        <p className="mt-6 text-center text-sm text-slate-400">
          Belum punya akun?{' '}
          <Link to="/register" className="font-semibold text-indigo-400 hover:text-indigo-300 transition-colors">
            Daftar di sini
          </Link>
        </p>
      </div>
    </div>
  );
}

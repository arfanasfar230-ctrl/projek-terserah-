import React from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LogOut, GraduationCap, LayoutDashboard, FileSpreadsheet, User, ShieldAlert } from 'lucide-react';

export const Layout = ({ children }) => {
  const { profile, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (err) {
      console.error('Logout failed:', err.message);
    }
  };

  const isActive = (path) => location.pathname === path;

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100 selection:bg-indigo-500/30 selection:text-indigo-200">
      {/* Top Navbar */}
      <nav className="glass-panel sticky top-0 z-40 w-full border-b border-slate-800/80 bg-slate-950/80 px-6 py-4 backdrop-blur-md">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          {/* Logo / Brand */}
          <Link to="/" className="flex items-center space-x-3 group">
            <div className="bg-gradient-to-tr from-indigo-500 to-purple-500 p-2.5 rounded-xl shadow-lg shadow-indigo-500/20 group-hover:scale-105 transition-all duration-300">
              <GraduationCap className="h-6 w-6 text-white" />
            </div>
            <div>
              <span className="font-extrabold text-xl tracking-tight bg-gradient-to-r from-white via-indigo-200 to-indigo-400 bg-clip-text text-transparent">
                PPDB Online
              </span>
              <span className="block text-[10px] text-indigo-400/80 uppercase font-semibold tracking-widest leading-none">
                Sistem Seleksi Realtime
              </span>
            </div>
          </Link>

          {/* User Details & Action */}
          {profile && (
            <div className="flex items-center space-x-6">
              {/* Profile card */}
              <div className="hidden md:flex items-center space-x-3 px-3 py-1.5 rounded-xl border border-slate-800 bg-slate-900/30">
                <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 text-indigo-400 font-bold uppercase">
                  {profile.nama.charAt(0)}
                </div>
                <div className="text-left leading-tight">
                  <p className="text-sm font-semibold text-slate-200">{profile.nama}</p>
                  <div className="flex items-center space-x-1">
                    <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full uppercase ${
                      profile.role === 'admin' 
                        ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' 
                        : 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20'
                    }`}>
                      {profile.role}
                    </span>
                    <span className="text-[10px] text-slate-500">{profile.email}</span>
                  </div>
                </div>
              </div>

              {/* Navigation Links */}
              <div className="flex items-center space-x-1">
                {profile.role === 'admin' ? (
                  <Link
                    to="/admin"
                    className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                      isActive('/admin')
                        ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                        : 'text-slate-400 hover:text-white hover:bg-slate-900/50'
                    }`}
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    <span>Panel Admin</span>
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/dashboard"
                      className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                        isActive('/dashboard')
                          ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                          : 'text-slate-400 hover:text-white hover:bg-slate-900/50'
                      }`}
                    >
                      <LayoutDashboard className="w-4 h-4" />
                      <span>Dashboard</span>
                    </Link>
                    <Link
                      to="/register-form"
                      className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                        isActive('/register-form')
                          ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                          : 'text-slate-400 hover:text-white hover:bg-slate-900/50'
                      }`}
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Form PPDB</span>
                    </Link>
                  </>
                )}

                {/* Logout Button */}
                <button
                  onClick={handleLogout}
                  className="flex items-center space-x-2 ml-2 px-4 py-2 rounded-xl text-sm font-medium text-rose-400 hover:text-white hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 transition-all cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">Keluar</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {children}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-6 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>© 2026 PPDB Online. All Rights Reserved.</p>
          <div className="flex items-center space-x-2 text-indigo-400/60">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Koneksi Supabase Realtime Aktif</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

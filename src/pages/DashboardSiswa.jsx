import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { 
  User, ClipboardList, TrendingUp, Award, HelpCircle, 
  CheckCircle2, XCircle, AlertTriangle, AlertCircle, Sparkles, BookOpen
} from 'lucide-react';

export default function DashboardSiswa() {
  const { profile } = useAuth();
  
  const [loading, setLoading] = useState(true);
  const [student, setStudent] = useState(null);
  const [scores, setScores] = useState(null);
  const [registration, setRegistration] = useState(null);
  const [settings, setSettings] = useState({
    nama_sekolah: 'SMA Negeri 1 PPDB',
    jumlah_kuota: 5,
    total_pendaftar: 0,
    total_diterima: 0,
    total_tidak_diterima: 0
  });

  const [displacedAlert, setDisplacedAlert] = useState(false);
  
  // Keep refs to detect rank/status changes
  const prevRegStatus = useRef(null);
  const prevRegRank = useRef(null);

  useEffect(() => {
    if (!profile) return;

    const fetchData = async () => {
      try {
        // 1. Get Settings
        const { data: settingsData } = await supabase
          .from('settings')
          .select('*')
          .single();
        if (settingsData) {
          setSettings(settingsData);
        }

        // 2. Get Student details
        const { data: studentData } = await supabase
          .from('students')
          .select('*')
          .eq('user_id', profile.id)
          .single();

        if (studentData) {
          setStudent(studentData);

          // Get scores
          const { data: scoresData } = await supabase
            .from('student_scores')
            .select('*')
            .eq('student_id', studentData.id)
            .single();
          setScores(scoresData);

          // Get registration
          const { data: regData } = await supabase
            .from('registrations')
            .select('*')
            .eq('student_id', studentData.id)
            .single();

          if (regData) {
            setRegistration(regData);
            prevRegStatus.current = regData.status;
            prevRegRank.current = regData.peringkat;
          }
        }
      } catch (err) {
        console.error('Error fetching dashboard data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();

    // 3. Set up REALTIME channel to listen to changes on registrations & settings
    const channel = supabase
      .channel('realtime-student-dashboard')
      // Listen to settings updates (quota, total counts)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'settings' },
        (payload) => {
          console.log('Realtime settings update:', payload.new);
          setSettings(payload.new);
        }
      )
      // Listen to current student's registration updates
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'registrations' },
        async (payload) => {
          // Verify if it concerns this student
          if (student && payload.new && payload.new.student_id === student.id) {
            console.log('Realtime registration update:', payload.new);
            const nextReg = payload.new;

            // Detect displacement: transitioned from "Diterima" to "Tidak diterima"
            if (prevRegStatus.current === 'Diterima' && nextReg.status === 'Tidak diterima') {
              setDisplacedAlert(true);
            }
            
            // Also update states
            setRegistration(nextReg);
            prevRegStatus.current = nextReg.status;
            prevRegRank.current = nextReg.peringkat;
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile, student]);

  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Not registered yet state
  if (!student) {
    return (
      <div className="max-w-xl mx-auto text-center py-16 animate-fade-in">
        <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-3xl p-8 space-y-6">
          <div className="w-16 h-16 bg-indigo-500/10 text-indigo-400 rounded-2xl flex items-center justify-center mx-auto border border-indigo-500/20">
            <ClipboardList className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-white">Formulir Belum Diisi</h2>
            <p className="text-sm text-slate-400">
              Anda belum mengisi formulir pendaftaran. Silakan isi data diri, nilai rapor, dan upload dokumen untuk berpartisipasi dalam seleksi PPDB.
            </p>
          </div>
          <Link
            to="/register-form"
            className="inline-flex items-center space-x-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-sm transition-all shadow-lg hover:shadow-indigo-500/20"
          >
            <span>Isi Formulir Sekarang</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Welcome Banner */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-white flex items-center gap-2">
            <span>Halo, {student.nama_lengkap}!</span>
            <Sparkles className="w-6 h-6 text-indigo-400" />
          </h1>
          <p className="text-slate-400 mt-1">Sistem Seleksi PPDB Realtime {settings.nama_sekolah}</p>
        </div>

        {registration && (
          <div className="px-4 py-2 border border-slate-800 bg-slate-900/30 rounded-xl">
            <span className="text-xs text-slate-500 font-bold uppercase tracking-wider block">No. Pendaftaran</span>
            <span className="text-sm font-mono font-bold text-indigo-300">{registration.nomor_pendaftaran}</span>
          </div>
        )}
      </div>

      {/* Displaced Alert (realtime warning when knocked out of quota) */}
      {displacedAlert && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 flex items-start space-x-3 animate-bounce">
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold">Pemberitahuan Seleksi</p>
            <p className="text-xs mt-1">Posisi seleksi Anda berubah dan belum masuk kuota penerimaan.</p>
          </div>
        </div>
      )}

      {/* Realtime Stats Summary Panel */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-panel p-5 rounded-2xl">
          <span className="text-xs text-slate-500 font-bold uppercase tracking-wider block">Kuota Penerimaan</span>
          <span className="text-2xl font-black text-white mt-1 block">{settings.jumlah_kuota} siswa</span>
        </div>
        <div className="glass-panel p-5 rounded-2xl">
          <span className="text-xs text-slate-500 font-bold uppercase tracking-wider block">Total Pendaftar</span>
          <span className="text-2xl font-black text-indigo-400 mt-1 block">{settings.total_pendaftar} siswa</span>
        </div>
        <div className="glass-panel p-5 rounded-2xl">
          <span className="text-xs text-slate-500 font-bold uppercase tracking-wider block">Ranking Saat Ini</span>
          <span className="text-2xl font-black text-purple-400 mt-1 block">
            {registration?.peringkat ? `#${registration.peringkat}` : 'Belum di-rank'}
          </span>
        </div>
        <div className="glass-panel p-5 rounded-2xl">
          <span className="text-xs text-slate-500 font-bold uppercase tracking-wider block">Status Kelayakan</span>
          <span className={`text-sm font-bold mt-2.5 inline-flex items-center px-2 py-0.5 rounded-full border ${
            registration?.status === 'Diterima' 
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
              : registration?.status === 'Tidak diterima'
                ? 'bg-rose-500/10 border-rose-500/20 text-rose-400'
                : 'bg-amber-500/10 border-amber-500/20 text-amber-400'
          }`}>
            {registration?.status || 'Menunggu seleksi'}
          </span>
        </div>
      </div>

      {/* Main Status Callout */}
      {registration && (
        <div className={`p-6 rounded-3xl border ${
          registration.status === 'Diterima' 
            ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-300' 
            : registration.status === 'Tidak diterima'
              ? 'bg-rose-500/5 border-rose-500/20 text-rose-300' 
              : 'bg-amber-500/5 border-amber-500/20 text-amber-300'
        }`}>
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-start space-x-4">
              <div className={`p-3 rounded-2xl ${
                registration.status === 'Diterima' 
                  ? 'bg-emerald-500/10' 
                  : registration.status === 'Tidak diterima'
                    ? 'bg-rose-500/10' 
                    : 'bg-amber-500/10'
              }`}>
                {registration.status === 'Diterima' && <CheckCircle2 className="w-8 h-8 text-emerald-400" />}
                {registration.status === 'Tidak diterima' && <XCircle className="w-8 h-8 text-rose-400" />}
                {registration.status === 'Menunggu seleksi' && <HelpCircle className="w-8 h-8 text-amber-400" />}
              </div>
              <div>
                <h3 className="text-xl font-bold">
                  {registration.status === 'Diterima' && 'Selamat! Anda Masuk Batas Kuota'}
                  {registration.status === 'Tidak diterima' && 'Saat Ini Anda Belum Masuk Batas Kuota'}
                  {registration.status === 'Menunggu seleksi' && 'Data Pendaftaran Sedang Diverifikasi'}
                </h3>
                <p className="text-sm text-slate-400 mt-1 max-w-2xl">
                  {registration.status === 'Diterima' && `Saat ini nilai rata-rata Anda (${scores?.rata_rata}) menempatkan Anda di peringkat ${registration.peringkat} dari kuota ${settings.jumlah_kuota} siswa. Pertahankan posisi Anda hingga penutupan.`}
                  {registration.status === 'Tidak diterima' && 'Maaf, saat ini posisi Anda belum masuk dalam batas penerimaan siswa berdasarkan hasil seleksi nilai. Silakan mempertimbangkan sekolah lain.'}
                  {registration.status === 'Menunggu seleksi' && 'Formulir Anda sudah kami terima. Seleksi ranking akan otomatis diperbarui begitu data nilai diverifikasi secara sistem.'}
                </p>
              </div>
            </div>
            
            <Link 
              to="/register-form"
              className="px-5 py-2.5 rounded-xl border border-slate-800 bg-slate-900/40 hover:bg-slate-900/60 transition-all text-xs font-semibold text-slate-300"
            >
              Perbarui Data
            </Link>
          </div>
        </div>
      )}

      {/* Student Details and Academic Scores Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Data Diri */}
        <div className="lg:col-span-2 glass-panel rounded-3xl p-6 shadow-md space-y-6">
          <h3 className="text-base font-bold text-slate-200 flex items-center gap-2 border-b border-slate-800 pb-3">
            <User className="w-4 h-4 text-indigo-400" />
            <span>Informasi Profil Calon Siswa</span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
            {[
              { label: 'Nama Lengkap', value: student.nama_lengkap },
              { label: 'NISN', value: student.nisn },
              { label: 'NIK', value: student.nik },
              { label: 'Nomor KK', value: student.no_kk },
              { label: 'Sekolah Asal', value: student.sekolah_asal },
              { label: 'Nomor HP', value: student.no_hp },
              { label: 'Tanggal Lahir', value: student.tanggal_lahir },
              { label: 'Jenis Kelamin', value: student.jenis_kelamin }
            ].map((d, i) => (
              <div key={i} className="border-b border-slate-900 pb-2">
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">{d.label}</span>
                <span className="text-sm text-slate-200 font-semibold block mt-0.5">{d.value || '-'}</span>
              </div>
            ))}
            <div className="md:col-span-2">
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Alamat Lengkap</span>
              <span className="text-sm text-slate-200 font-semibold block mt-0.5">{student.alamat || '-'}</span>
            </div>
          </div>
        </div>

        {/* Nilai Rapor */}
        <div className="glass-panel rounded-3xl p-6 shadow-md flex flex-col justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-200 flex items-center gap-2 border-b border-slate-800 pb-3 mb-6">
              <BookOpen className="w-4 h-4 text-indigo-400" />
              <span>Nilai Rapor Akademik</span>
            </h3>

            <div className="space-y-4">
              {[
                { label: 'Matematika', score: scores?.matematika },
                { label: 'Bahasa Indonesia', score: scores?.bahasa_indonesia },
                { label: 'Bahasa Inggris', score: scores?.bahasa_inggris },
                { label: 'IPA', score: scores?.ipa },
                { label: 'IPS', score: scores?.ips }
              ].map((mapel, idx) => (
                <div key={idx} className="flex justify-between items-center border-b border-slate-900 pb-2">
                  <span className="text-sm text-slate-400 font-medium">{mapel.label}</span>
                  <span className="text-sm font-bold text-slate-200">{mapel.score?.toFixed(2) || '0.00'}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-6 mt-6 border-t border-slate-800 flex justify-between items-center">
            <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Rata-rata Nilai</span>
            <span className="text-3xl font-black bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
              {scores?.rata_rata?.toFixed(2) || '0.00'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

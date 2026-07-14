import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { 
  Users, CheckCircle, XCircle, Settings, Search, 
  Filter, Eye, Check, RefreshCw, Award, FileText, Loader2, Edit3
} from 'lucide-react';

export default function DashboardAdmin() {
  const [registrants, setRegistrants] = useState([]);
  const [filteredRegistrants, setFilteredRegistrants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);

  // Settings states
  const [settings, setSettings] = useState({
    id: 1,
    nama_sekolah: 'SMA Negeri 1 PPDB',
    jumlah_kuota: 5,
    total_pendaftar: 0,
    total_diterima: 0,
    total_tidak_diterima: 0
  });
  const [newQuota, setNewQuota] = useState('');

  // Filter & Search states
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  // Modal states
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [studentDocs, setStudentDocs] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);

  // Fetch all registrations with nested joins
  const fetchAllData = async () => {
    try {
      setLoading(true);
      // 1. Get Settings
      const { data: settingsData } = await supabase
        .from('settings')
        .select('*')
        .single();
      if (settingsData) {
        setSettings(settingsData);
        setNewQuota(settingsData.jumlah_kuota.toString());
      }

      // 2. Get Registrations
      const { data: regs, error } = await supabase
        .from('registrations')
        .select(`
          id,
          nomor_pendaftaran,
          peringkat,
          status,
          created_at,
          student_id,
          students (
            id,
            nama_lengkap,
            nisn,
            sekolah_asal,
            is_verified,
            student_scores (
              matematika,
              bahasa_indonesia,
              bahasa_inggris,
              ipa,
              ips,
              rata_rata
            )
          )
        `);

      if (error) throw error;
      setRegistrants(regs || []);
    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();

    // Setup REALTIME channel for updates
    const channel = supabase
      .channel('realtime-admin-dashboard')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'registrations' },
        () => {
          console.log('Realtime registration update triggered refetch');
          fetchAllData();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'settings' },
        (payload) => {
          console.log('Realtime settings update:', payload.new);
          if (payload.new) {
            setSettings(payload.new);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'students' },
        () => {
          console.log('Realtime students update triggered refetch');
          fetchAllData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Filter application list
  useEffect(() => {
    let result = [...registrants];

    // Search filter
    if (searchTerm) {
      const query = searchTerm.toLowerCase();
      result = result.filter(reg => 
        reg.students?.nama_lengkap?.toLowerCase().includes(query) ||
        reg.students?.nisn?.includes(query) ||
        reg.students?.sekolah_asal?.toLowerCase().includes(query)
      );
    }

    // Status filter
    if (statusFilter !== 'All') {
      result = result.filter(reg => reg.status === statusFilter);
    }

    // Sort: Peringkat ascending (Nulls at the bottom)
    result.sort((a, b) => {
      if (a.peringkat === null || a.peringkat === undefined) return 1;
      if (b.peringkat === null || b.peringkat === undefined) return -1;
      return a.peringkat - b.peringkat;
    });

    setFilteredRegistrants(result);
  }, [registrants, searchTerm, statusFilter]);

  // Update Quota
  const handleUpdateQuota = async (e) => {
    e.preventDefault();
    if (!newQuota) return;
    try {
      const { error } = await supabase
        .from('settings')
        .update({ jumlah_kuota: parseInt(newQuota) })
        .eq('id', settings.id);
      
      if (error) throw error;
      alert('Kuota sekolah berhasil diperbarui!');
    } catch (err) {
      alert(`Gagal memperbarui kuota: ${err.message}`);
    }
  };

  // Toggle student verification state
  const handleToggleVerification = async (studentId, currentStatus) => {
    setActionLoading(studentId);
    try {
      const { error } = await supabase
        .from('students')
        .update({ is_verified: !currentStatus })
        .eq('id', studentId);

      if (error) throw error;
    } catch (err) {
      alert(`Gagal merubah status verifikasi: ${err.message}`);
    } finally {
      setActionLoading(null);
    }
  };

  // Open documents viewer
  const handleViewDocuments = async (student) => {
    setSelectedStudent(student);
    setModalOpen(true);
    setModalLoading(true);
    try {
      const { data: docs, error } = await supabase
        .from('documents')
        .select('*')
        .eq('student_id', student.id);
      if (error) throw error;
      setStudentDocs(docs || []);
    } catch (err) {
      console.error(err);
      alert('Gagal mengambil dokumen siswa.');
    } finally {
      setModalLoading(false);
    }
  };

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Title */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-extrabold text-white">Panel Administrator PPDB</h1>
          <p className="text-slate-400 mt-1">Mengelola pendaftaran, status seleksi, dan kuota siswa baru.</p>
        </div>
        <button
          onClick={fetchAllData}
          className="flex items-center space-x-2 px-4 py-2 border border-slate-800 bg-slate-900/30 hover:bg-slate-900/60 rounded-xl text-xs font-semibold text-indigo-400 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Segarkan Data</span>
        </button>
      </div>

      {/* Stats Counter & Quota Editor Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Statistics Panels */}
        <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="glass-panel p-5 rounded-2xl">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center border border-indigo-500/20 mb-3">
              <Users className="w-5 h-5" />
            </div>
            <span className="text-xs text-slate-500 font-bold uppercase tracking-wider block">Total Pendaftar</span>
            <span className="text-2xl font-black text-white mt-1 block">{settings.total_pendaftar} siswa</span>
          </div>

          <div className="glass-panel p-5 rounded-2xl">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center border border-emerald-500/20 mb-3">
              <CheckCircle className="w-5 h-5" />
            </div>
            <span className="text-xs text-slate-500 font-bold uppercase tracking-wider block">Diterima</span>
            <span className="text-2xl font-black text-emerald-400 mt-1 block">{settings.total_diterima} siswa</span>
          </div>

          <div className="glass-panel p-5 rounded-2xl">
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-400 flex items-center justify-center border border-rose-500/20 mb-3">
              <XCircle className="w-5 h-5" />
            </div>
            <span className="text-xs text-slate-500 font-bold uppercase tracking-wider block">Tidak Diterima</span>
            <span className="text-2xl font-black text-rose-400 mt-1 block">{settings.total_tidak_diterima} siswa</span>
          </div>

          <div className="glass-panel p-5 rounded-2xl">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-400 flex items-center justify-center border border-purple-500/20 mb-3">
              <Award className="w-5 h-5" />
            </div>
            <span className="text-xs text-slate-500 font-bold uppercase tracking-wider block">Kuota Aktif</span>
            <span className="text-2xl font-black text-purple-400 mt-1 block">{settings.jumlah_kuota} siswa</span>
          </div>
        </div>

        {/* Quota Settings Panel */}
        <div className="glass-panel rounded-3xl p-5 shadow-lg flex flex-col justify-center">
          <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2 border-b border-slate-800 pb-3 mb-4">
            <Settings className="w-4 h-4 text-indigo-400" />
            <span>Pengaturan Kuota Penerimaan</span>
          </h3>
          <form onSubmit={handleUpdateQuota} className="flex gap-2">
            <input
              type="number"
              min="1"
              value={newQuota}
              onChange={(e) => setNewQuota(e.target.value)}
              className="flex-1 px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-white"
              placeholder="Jumlah kuota"
            />
            <button
              type="submit"
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-sm cursor-pointer shadow-lg shadow-indigo-600/15 transition-all"
            >
              Simpan
            </button>
          </form>
        </div>

      </div>

      {/* Filter and Table List */}
      <div className="glass-panel rounded-3xl p-6 shadow-xl space-y-6">
        
        {/* Search & Filters Controls */}
        <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="relative w-full sm:max-w-xs">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-500">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="text"
              placeholder="Cari nama, NISN, sekolah..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-white"
            />
          </div>

          <div className="flex items-center space-x-2 w-full sm:w-auto">
            <Filter className="w-4 h-4 text-slate-500" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-white appearance-none cursor-pointer w-full sm:w-auto min-w-[150px]"
            >
              <option value="All">Semua Status</option>
              <option value="Diterima">Diterima</option>
              <option value="Tidak diterima">Tidak diterima</option>
              <option value="Menunggu seleksi">Menunggu seleksi</option>
            </select>
          </div>
        </div>

        {/* Table Content */}
        {loading ? (
          <div className="py-20 text-center">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-500 mx-auto" />
            <p className="text-slate-400 text-sm mt-3">Mengambil data calon siswa...</p>
          </div>
        ) : filteredRegistrants.length === 0 ? (
          <div className="py-20 text-center text-slate-500 text-sm">
            Tidak ada pendaftar yang cocok dengan filter saat ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 text-xs font-bold uppercase tracking-wider">
                  <th className="py-4 px-4 text-center">Rank</th>
                  <th className="py-4 px-4">Nama Siswa</th>
                  <th className="py-4 px-4">NISN</th>
                  <th className="py-4 px-4">Sekolah Asal</th>
                  <th className="py-4 px-4 text-center">Nilai Rapor (MTK | IND | ING | IPA | IPS)</th>
                  <th className="py-4 px-4 text-center">Rata-rata</th>
                  <th className="py-4 px-4 text-center">Verifikasi</th>
                  <th className="py-4 px-4 text-center">Status</th>
                  <th className="py-4 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/60">
                {filteredRegistrants.map((reg, index) => {
                  const student = reg.students;
                  const scores = Array.isArray(student?.student_scores) 
                    ? student.student_scores[0] 
                    : student?.student_scores;
                  
                  return (
                    <tr key={reg.id} className="hover:bg-slate-900/20 transition-colors">
                      {/* Ranking */}
                      <td className="py-4 px-4 text-center font-extrabold text-slate-300">
                        {reg.peringkat ? `#${reg.peringkat}` : '-'}
                      </td>
                      
                      {/* Nama */}
                      <td className="py-4 px-4 font-semibold text-slate-200">
                        {student?.nama_lengkap || 'Siswa Baru'}
                      </td>

                      {/* NISN */}
                      <td className="py-4 px-4 font-mono text-xs text-slate-400">
                        {student?.nisn || '-'}
                      </td>

                      {/* Sekolah Asal */}
                      <td className="py-4 px-4 text-slate-400">
                        {student?.sekolah_asal || '-'}
                      </td>

                      {/* Scores Detail */}
                      <td className="py-4 px-4 text-center text-xs text-slate-500 font-mono">
                        {scores ? (
                          <span>
                            {scores.matematika} | {scores.bahasa_indonesia} | {scores.bahasa_inggris} | {scores.ipa} | {scores.ips}
                          </span>
                        ) : (
                          '-'
                        )}
                      </td>

                      {/* Rata-rata */}
                      <td className="py-4 px-4 text-center font-bold text-slate-300">
                        {scores?.rata_rata?.toFixed(2) || '-'}
                      </td>

                      {/* Verifikasi Switcher */}
                      <td className="py-4 px-4 text-center">
                        <button
                          disabled={actionLoading === student?.id}
                          onClick={() => handleToggleVerification(student.id, student.is_verified)}
                          className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
                            student?.is_verified
                              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400 hover:bg-rose-500/10 hover:border-rose-500/20 hover:text-rose-400'
                              : 'bg-slate-950 border-slate-800 text-slate-500 hover:bg-indigo-500/10 hover:border-indigo-500/20 hover:text-indigo-400'
                          }`}
                          title={student?.is_verified ? "Batalkan Verifikasi" : "Verifikasi Data Siswa"}
                        >
                          {actionLoading === student?.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : student?.is_verified ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <span className="text-[10px] px-1 font-bold">Verif</span>
                          )}
                        </button>
                      </td>

                      {/* Status */}
                      <td className="py-4 px-4 text-center">
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                          reg.status === 'Diterima'
                            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                            : reg.status === 'Tidak diterima'
                              ? 'bg-rose-500/10 border-rose-500/20 text-rose-400'
                              : 'bg-amber-500/10 border-amber-500/20 text-amber-400'
                        }`}>
                          {reg.status}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-4 text-right">
                        <button
                          onClick={() => handleViewDocuments(student)}
                          className="flex items-center space-x-1.5 ml-auto px-3 py-1.5 border border-slate-800 bg-slate-950 hover:bg-slate-900/60 text-slate-300 hover:text-indigo-400 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Dokumen</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

      </div>

      {/* Document View Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setModalOpen(false)}></div>
          
          <div className="glass-panel w-full max-w-lg rounded-3xl p-6 shadow-2xl relative z-10 animate-fade-in max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3 mb-4">
              <h3 className="font-bold text-lg text-white">
                Dokumen: {selectedStudent?.nama_lengkap}
              </h3>
              <button 
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-white transition-colors cursor-pointer text-sm font-semibold"
              >
                Tutup
              </button>
            </div>

            {modalLoading ? (
              <div className="py-12 text-center">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-500 mx-auto" />
              </div>
            ) : studentDocs.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-sm">
                Belum ada dokumen yang diupload oleh calon siswa ini.
              </div>
            ) : (
              <div className="space-y-4">
                {studentDocs.map((doc) => (
                  <div key={doc.id} className="border border-slate-850 p-4 rounded-2xl bg-slate-950/40 flex items-center justify-between">
                    <div>
                      <span className="block text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                        Jenis File: {doc.jenis_file.toUpperCase()}
                      </span>
                      <span className="block text-xs font-medium text-slate-300 mt-1 truncate max-w-[200px]">
                        {doc.nama_file}
                      </span>
                    </div>
                    <a
                      href={doc.file_url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center space-x-1.5 px-3 py-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 text-indigo-400 rounded-lg text-xs font-semibold transition-all"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Buka File</span>
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { 
  User, MapPin, School, FileText, UploadCloud, CheckCircle, 
  ChevronRight, ChevronLeft, Trash2, Loader2, Eye, FileUp
} from 'lucide-react';

export default function FormPendaftaran() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [fetchLoading, setFetchLoading] = useState(true);
  const [hasRegistered, setHasRegistered] = useState(false);
  const [studentId, setStudentId] = useState(null);

  // Document upload states
  const [uploads, setUploads] = useState({
    foto: { file: null, url: '', name: '', status: 'idle', progress: 0 },
    kk: { file: null, url: '', name: '', status: 'idle', progress: 0 },
    akta: { file: null, url: '', name: '', status: 'idle', progress: 0 },
    ijazah_skl: { file: null, url: '', name: '', status: 'idle', progress: 0 }
  });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isValid }
  } = useForm({
    mode: 'onChange',
    defaultValues: {
      nama_lengkap: profile?.nama || '',
      nisn: '',
      no_kk: '',
      nik: '',
      tempat_lahir: '',
      tanggal_lahir: '',
      jenis_kelamin: 'Laki-laki',
      alamat: '',
      no_hp: '',
      sekolah_asal: '',
      tahun_lulus: new Date().getFullYear(),
      alamat_sekolah: '',
      matematika: 0,
      bahasa_indonesia: 0,
      bahasa_inggris: 0,
      ipa: 0,
      ips: 0
    }
  });

  // Watch grades to calculate dynamic average
  const matematika = watch('matematika');
  const bahasa_indonesia = watch('bahasa_indonesia');
  const bahasa_inggris = watch('bahasa_inggris');
  const ipa = watch('ipa');
  const ips = watch('ips');

  const averageScore = (
    (parseFloat(matematika || 0) +
     parseFloat(bahasa_indonesia || 0) +
     parseFloat(bahasa_inggris || 0) +
     parseFloat(ipa || 0) +
     parseFloat(ips || 0)) / 5
  ).toFixed(2);

  // Check if student already has a registration
  useEffect(() => {
    const loadExistingData = async () => {
      if (!profile) return;
      try {
        // Find if student profile exists for users.id
        const { data: student, error: studentErr } = await supabase
          .from('students')
          .select('*')
          .eq('user_id', profile.id)
          .single();

        if (student) {
          setStudentId(student.id);
          // Set form fields
          setValue('nama_lengkap', student.nama_lengkap);
          setValue('nisn', student.nisn);
          setValue('no_kk', student.no_kk);
          setValue('nik', student.nik);
          setValue('alamat', student.alamat);
          setValue('tanggal_lahir', student.tanggal_lahir);
          setValue('jenis_kelamin', student.jenis_kelamin);
          setValue('no_hp', student.no_hp);
          setValue('sekolah_asal', student.sekolah_asal);

          // Get scores
          const { data: scores } = await supabase
            .from('student_scores')
            .select('*')
            .eq('student_id', student.id)
            .single();

          if (scores) {
            setValue('matematika', scores.matematika);
            setValue('bahasa_indonesia', scores.bahasa_indonesia);
            setValue('bahasa_inggris', scores.bahasa_inggris);
            setValue('ipa', scores.ipa);
            setValue('ips', scores.ips);
          }

          // Get documents
          const { data: docs } = await supabase
            .from('documents')
            .select('*')
            .eq('student_id', student.id);

          if (docs) {
            const updatedUploads = { ...uploads };
            docs.forEach(doc => {
              if (updatedUploads[doc.jenis_file]) {
                updatedUploads[doc.jenis_file] = {
                  file: null,
                  url: doc.file_url,
                  name: doc.nama_file,
                  status: 'uploaded',
                  progress: 100
                };
              }
            });
            setUploads(updatedUploads);
          }

          // Check if registration number exists
          const { data: reg } = await supabase
            .from('registrations')
            .select('id')
            .eq('student_id', student.id)
            .single();

          if (reg) {
            setHasRegistered(true);
          }
        }
      } catch (err) {
        console.error('Error fetching existing data:', err);
      } finally {
        setFetchLoading(false);
      }
    };

    loadExistingData();
  }, [profile, setValue]);

  // File validator & handler
  const handleFileChange = (e, type) => {
    const file = e.target.files[0];
    if (!file) return;

    // Validate size (2MB)
    if (file.size > 2 * 1024 * 1024) {
      alert('Ukuran file tidak boleh melebihi 2MB!');
      return;
    }

    // Validate type (images + pdf)
    const allowedTypes = ['image/jpeg', 'image/png', 'application/pdf'];
    if (!allowedTypes.includes(file.type)) {
      alert('Tipe file harus JPG, PNG, atau PDF!');
      return;
    }

    // Create local object URL for preview
    const localUrl = URL.createObjectURL(file);
    setUploads(prev => ({
      ...prev,
      [type]: {
        file,
        url: localUrl,
        name: file.name,
        status: 'ready',
        progress: 0
      }
    }));
  };

  const removeFile = (type) => {
    setUploads(prev => ({
      ...prev,
      [type]: { file: null, url: '', name: '', status: 'idle', progress: 0 }
    }));
  };

  // Upload a single file to Supabase Storage
  const uploadToStorage = async (file, type, sid) => {
    const ext = file.name.split('.').pop();
    const fileName = `${type}_${Date.now()}.${ext}`;
    const filePath = `${sid}/${fileName}`;

    // Upload
    const { error: uploadError } = await supabase.storage
      .from('student-documents')
      .upload(filePath, file, { cacheControl: '3600', upsert: true });

    if (uploadError) {
      // If bucket doesn't exist, we notify
      if (uploadError.message.includes('bucket not found') || uploadError.message.includes('does not exist')) {
        throw new Error('Storage bucket "student-documents" belum dibuat di Supabase console. Hubungi Admin.');
      }
      throw uploadError;
    }

    // Get public URL
    const { data } = supabase.storage
      .from('student-documents')
      .getPublicUrl(filePath);

    return { url: data.publicUrl, name: file.name };
  };

  const onSubmit = async (data) => {
    if (!profile) return;
    setLoading(true);

    try {
      // 1. Create or Update Student Record
      const studentData = {
        user_id: profile.id,
        nama_lengkap: data.nama_lengkap,
        nisn: data.nisn,
        no_kk: data.no_kk,
        nik: data.nik,
        sekolah_asal: data.sekolah_asal,
        alamat: data.alamat,
        tanggal_lahir: data.tanggal_lahir,
        jenis_kelamin: data.jenis_kelamin,
        no_hp: data.no_hp
      };

      let activeSid = studentId;

      if (activeSid) {
        // Update
        const { error } = await supabase
          .from('students')
          .update(studentData)
          .eq('id', activeSid);
        if (error) throw error;
      } else {
        // Insert
        const { data: newStudent, error } = await supabase
          .from('students')
          .insert(studentData)
          .select('id')
          .single();
        if (error) throw error;
        activeSid = newStudent.id;
        setStudentId(activeSid);
      }

      // 2. Insert or Update Scores
      const scoreData = {
        student_id: activeSid,
        matematika: parseFloat(data.matematika),
        bahasa_indonesia: parseFloat(data.bahasa_indonesia),
        bahasa_inggris: parseFloat(data.bahasa_inggris),
        ipa: parseFloat(data.ipa),
        ips: parseFloat(data.ips),
        rata_rata: parseFloat(averageScore) // Calculated by trigger, but we pass it anyway
      };

      const { error: scoreErr } = await supabase
        .from('student_scores')
        .upsert(scoreData, { onConflict: 'student_id' });
      if (scoreErr) throw scoreErr;

      // 3. Upload files to Storage & Save to documents table
      for (const [type, state] of Object.entries(uploads)) {
        if (state.file && state.status === 'ready') {
          // Update status
          setUploads(prev => ({
            ...prev,
            [type]: { ...prev[type], status: 'uploading' }
          }));

          const { url, name } = await uploadToStorage(state.file, type, activeSid);

          // Save to documents table
          const { error: docErr } = await supabase
            .from('documents')
            .insert({
              student_id: activeSid,
              nama_file: name,
              file_url: url,
              jenis_file: type
            });

          if (docErr) throw docErr;

          setUploads(prev => ({
            ...prev,
            [type]: { ...prev[type], status: 'uploaded', url }
          }));
        }
      }

      // 4. Create Registration entry (if not exists)
      if (!hasRegistered) {
        const registrationNumber = `PPDB-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
        const { error: regErr } = await supabase
          .from('registrations')
          .insert({
            student_id: activeSid,
            nomor_pendaftaran: registrationNumber,
            status: 'Menunggu seleksi'
          });
        if (regErr) throw regErr;
        setHasRegistered(true);
      }

      // Success Redirect
      alert('Pendaftaran PPDB berhasil disimpan!');
      navigate('/dashboard');
    } catch (err) {
      console.error(err);
      alert(`Terjadi kesalahan: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const nextStep = () => setStep(prev => Math.min(prev + 1, 3));
  const prevStep = () => setStep(prev => Math.max(prev - 1, 1));

  if (fetchLoading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-10 h-10 animate-spin text-indigo-500 mx-auto mb-4" />
          <p className="text-slate-400">Memuat formulir pendaftaran...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto animate-fade-in">
      {/* Title */}
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold text-white">Formulir Pendaftaran PPDB</h1>
        <p className="text-slate-400 mt-2">
          {hasRegistered 
            ? 'Anda telah mengisi formulir ini. Anda dapat memperbarui data Anda jika diperlukan.' 
            : 'Lengkapi formulir di bawah ini dengan data yang valid untuk memulai proses seleksi.'}
        </p>
      </div>

      {/* Progress Tracker */}
      <div className="mb-10 relative">
        <div className="absolute top-1/2 left-0 right-0 h-0.5 bg-slate-800 -translate-y-1/2 z-0"></div>
        <div 
          className="absolute top-1/2 left-0 h-0.5 bg-indigo-600 -translate-y-1/2 z-0 transition-all duration-300"
          style={{ width: `${((step - 1) / 2) * 100}%` }}
        ></div>
        <div className="relative flex justify-between z-10">
          {[
            { label: 'Data Pribadi', step: 1, icon: User },
            { label: 'Sekolah & Nilai', step: 2, icon: School },
            { label: 'Upload Dokumen', step: 3, icon: FileText }
          ].map((item, idx) => {
            const Icon = item.icon;
            const isCompleted = step > item.step;
            const isActive = step === item.step;
            return (
              <div key={idx} className="flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => setStep(item.step)}
                  className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm border-2 transition-all ${
                    isCompleted 
                      ? 'bg-indigo-600 border-indigo-600 text-white' 
                      : isActive 
                        ? 'bg-slate-900 border-indigo-500 text-indigo-400 shadow-lg shadow-indigo-500/10' 
                        : 'bg-slate-950 border-slate-800 text-slate-500'
                  }`}
                >
                  {isCompleted ? <CheckCircle className="w-5 h-5" /> : <Icon className="w-4 h-4" />}
                </button>
                <span className={`text-xs font-semibold mt-2.5 ${isActive ? 'text-indigo-400 font-bold' : 'text-slate-500'}`}>
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Form Content */}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
        
        {/* STEP 1: PERSONAL DATA */}
        {step === 1 && (
          <div className="glass-panel rounded-3xl p-8 shadow-xl space-y-6">
            <h3 className="text-lg font-bold text-slate-200 border-b border-slate-800 pb-3 flex items-center space-x-2">
              <User className="w-5 h-5 text-indigo-400" />
              <span>Lengkapi Data Diri Pribadi</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Nama Lengkap */}
              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Nama Lengkap</label>
                <input 
                  type="text"
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-white"
                  {...register('nama_lengkap', { required: 'Nama lengkap wajib diisi' })}
                />
                {errors.nama_lengkap && <p className="text-xs text-rose-400 mt-1">{errors.nama_lengkap.message}</p>}
              </div>

              {/* NISN */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">NISN</label>
                <input 
                  type="text"
                  placeholder="10 digit NISN"
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-white"
                  {...register('nisn', { 
                    required: 'NISN wajib diisi',
                    pattern: { value: /^\d{10}$/, message: 'NISN harus 10 digit angka' }
                  })}
                />
                {errors.nisn && <p className="text-xs text-rose-400 mt-1">{errors.nisn.message}</p>}
              </div>

              {/* NIK */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">NIK</label>
                <input 
                  type="text"
                  placeholder="16 digit NIK"
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-white"
                  {...register('nik', { 
                    required: 'NIK wajib diisi',
                    pattern: { value: /^\d{16}$/, message: 'NIK harus 16 digit angka' }
                  })}
                />
                {errors.nik && <p className="text-xs text-rose-400 mt-1">{errors.nik.message}</p>}
              </div>

              {/* Nomor KK */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Nomor KK</label>
                <input 
                  type="text"
                  placeholder="16 digit Nomor KK"
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-white"
                  {...register('no_kk', { 
                    required: 'Nomor KK wajib diisi',
                    pattern: { value: /^\d{16}$/, message: 'Nomor KK harus 16 digit angka' }
                  })}
                />
                {errors.no_kk && <p className="text-xs text-rose-400 mt-1">{errors.no_kk.message}</p>}
              </div>

              {/* Nomor HP */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Nomor HP / WhatsApp</label>
                <input 
                  type="text"
                  placeholder="Contoh: 08123456789"
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-white"
                  {...register('no_hp', { required: 'Nomor HP wajib diisi' })}
                />
                {errors.no_hp && <p className="text-xs text-rose-400 mt-1">{errors.no_hp.message}</p>}
              </div>

              {/* Tempat Lahir */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Tempat Lahir</label>
                <input 
                  type="text"
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-white"
                  {...register('tempat_lahir', { required: 'Tempat lahir wajib diisi' })}
                />
                {errors.tempat_lahir && <p className="text-xs text-rose-400 mt-1">{errors.tempat_lahir.message}</p>}
              </div>

              {/* Tanggal Lahir */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Tanggal Lahir</label>
                <input 
                  type="date"
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-white"
                  {...register('tanggal_lahir', { required: 'Tanggal lahir wajib diisi' })}
                />
                {errors.tanggal_lahir && <p className="text-xs text-rose-400 mt-1">{errors.tanggal_lahir.message}</p>}
              </div>

              {/* Jenis Kelamin */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Jenis Kelamin</label>
                <select 
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-white appearance-none cursor-pointer"
                  {...register('jenis_kelamin')}
                >
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </div>

              {/* Alamat Rumah */}
              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center space-x-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-500" />
                  <span>Alamat Lengkap Rumah</span>
                </label>
                <textarea 
                  rows="3"
                  placeholder="Jalan, RT/RW, Dusun, Desa/Kelurahan, Kecamatan, Kota/Kabupaten"
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-white"
                  {...register('alamat', { required: 'Alamat lengkap wajib diisi' })}
                ></textarea>
                {errors.alamat && <p className="text-xs text-rose-400 mt-1">{errors.alamat.message}</p>}
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: SCHOOL ORIGIN & SCORES */}
        {step === 2 && (
          <div className="space-y-6">
            {/* Sekolah Asal */}
            <div className="glass-panel rounded-3xl p-8 shadow-xl space-y-6">
              <h3 className="text-lg font-bold text-slate-200 border-b border-slate-800 pb-3 flex items-center space-x-2">
                <School className="w-5 h-5 text-indigo-400" />
                <span>Data Sekolah Asal</span>
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Nama Sekolah Sebelumnya (SMP/MTs)</label>
                  <input 
                    type="text"
                    placeholder="Nama SMP/MTs asal"
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-white"
                    {...register('sekolah_asal', { required: 'Sekolah asal wajib diisi' })}
                  />
                  {errors.sekolah_asal && <p className="text-xs text-rose-400 mt-1">{errors.sekolah_asal.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Tahun Lulus</label>
                  <input 
                    type="number"
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-white"
                    {...register('tahun_lulus', { required: 'Tahun lulus wajib diisi' })}
                  />
                </div>
              </div>
            </div>

            {/* Nilai Akademik */}
            <div className="glass-panel rounded-3xl p-8 shadow-xl space-y-6">
              <h3 className="text-lg font-bold text-slate-200 border-b border-slate-800 pb-3 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <FileText className="w-5 h-5 text-indigo-400" />
                  <span>Nilai Rapor (Skala 0 - 100)</span>
                </div>
                <div className="text-xs text-slate-500">Nilai Semester Terakhir</div>
              </h3>

              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                {[
                  { name: 'matematika', label: 'Matematika' },
                  { name: 'bahasa_indonesia', label: 'B. Indonesia' },
                  { name: 'bahasa_inggris', label: 'B. Inggris' },
                  { name: 'ipa', label: 'IPA' },
                  { name: 'ips', label: 'IPS' }
                ].map((subject, idx) => (
                  <div key={idx}>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 text-center">{subject.label}</label>
                    <input 
                      type="number"
                      step="0.01"
                      placeholder="0.0"
                      className="w-full text-center px-2 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-white"
                      {...register(subject.name, { 
                        required: 'Wajib',
                        min: { value: 0, message: 'Min 0' },
                        max: { value: 100, message: 'Max 100' }
                      })}
                    />
                    {errors[subject.name] && <p className="text-xs text-rose-400 mt-1 text-center">{errors[subject.name].message}</p>}
                  </div>
                ))}
              </div>

              {/* Dynamic Average Panel */}
              <div className="mt-8 p-6 rounded-2xl bg-indigo-950/20 border border-indigo-900/30 flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-slate-200">Rata-rata Nilai Hasil Hitung:</h4>
                  <p className="text-xs text-slate-400 mt-1">Rata-rata dihitung otomatis dari 5 mata pelajaran di atas.</p>
                </div>
                <div className="text-right">
                  <span className="text-4xl font-black bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
                    {averageScore}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: DOCUMENT UPLOAD */}
        {step === 3 && (
          <div className="glass-panel rounded-3xl p-8 shadow-xl space-y-6">
            <h3 className="text-lg font-bold text-slate-200 border-b border-slate-800 pb-3 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <UploadCloud className="w-5 h-5 text-indigo-400" />
                <span>Upload Dokumen Pendukung</span>
              </div>
              <span className="text-xs text-slate-500">Maks. 2MB per file (Format: JPG, PNG, PDF)</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[
                { type: 'foto', label: 'Pas Foto Siswa (3x4)' },
                { type: 'kk', label: 'Kartu Keluarga (KK)' },
                { type: 'akta', label: 'Akta Kelahiran' },
                { type: 'ijazah_skl', label: 'Ijazah / SKL' }
              ].map((doc, idx) => {
                const ustate = uploads[doc.type];
                return (
                  <div key={idx} className="p-5 border border-dashed border-slate-800 hover:border-indigo-500/50 rounded-2xl bg-slate-900/10 flex flex-col justify-between transition-colors min-h-[220px]">
                    <div>
                      <span className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">{doc.label}</span>
                      
                      {ustate.status === 'idle' && (
                        <label className="cursor-pointer flex flex-col items-center justify-center p-6 border border-slate-800 bg-slate-950/40 rounded-xl hover:bg-slate-900/30 transition-all text-center">
                          <FileUp className="w-8 h-8 text-slate-500 mb-2" />
                          <span className="text-xs text-indigo-400 font-semibold">Pilih File</span>
                          <span className="text-[10px] text-slate-600 mt-1">Drag & drop di sini</span>
                          <input 
                            type="file" 
                            accept="image/jpeg,image/png,application/pdf"
                            className="hidden"
                            onChange={(e) => handleFileChange(e, doc.type)}
                          />
                        </label>
                      )}

                      {ustate.status !== 'idle' && (
                        <div className="bg-slate-950/60 border border-slate-800 p-3.5 rounded-xl">
                          <div className="flex items-center justify-between gap-3">
                            <div className="truncate flex-1">
                              <p className="text-xs font-semibold text-slate-300 truncate">{ustate.name}</p>
                              {ustate.status === 'ready' && <span className="text-[10px] text-amber-400 font-medium">Belum disimpan</span>}
                              {ustate.status === 'uploading' && <span className="text-[10px] text-indigo-400 font-medium">Mengupload...</span>}
                              {ustate.status === 'uploaded' && <span className="text-[10px] text-emerald-400 font-medium">Tersimpan</span>}
                            </div>
                            
                            <div className="flex items-center space-x-2">
                              {ustate.url && (
                                <a 
                                  href={ustate.url} 
                                  target="_blank" 
                                  rel="noreferrer"
                                  className="p-2 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/20 transition-all"
                                  title="Pratinjau File"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => removeFile(doc.type)}
                                className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 transition-all cursor-pointer"
                                title="Hapus"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Buttons Controls */}
        <div className="flex justify-between items-center pt-4">
          <button
            type="button"
            onClick={prevStep}
            disabled={step === 1 || loading}
            className="flex items-center space-x-2 px-5 py-3 rounded-xl text-sm font-semibold border border-slate-800 bg-slate-900/20 hover:bg-slate-900/50 text-slate-300 disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Sebelumnya</span>
          </button>

          {step < 3 ? (
            <button
              type="button"
              onClick={nextStep}
              className="flex items-center space-x-2 px-6 py-3 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/10 transition-all cursor-pointer"
            >
              <span>Lanjutkan</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={loading}
              className="flex items-center space-x-2 px-6 py-3 rounded-xl text-sm font-semibold bg-gradient-to-r from-emerald-600 to-indigo-600 hover:from-emerald-500 hover:to-indigo-500 disabled:from-emerald-600/50 disabled:to-indigo-600/50 text-white shadow-lg shadow-emerald-500/10 disabled:cursor-not-allowed cursor-pointer transition-all"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4" />
                  <span>Simpan Pendaftaran</span>
                </>
              )}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

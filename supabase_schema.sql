-- PPDB (Penerimaan Peserta Didik Baru) Supabase Schema
-- Copy and execute this SQL script in the Supabase SQL Editor.

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- 1. Users Table (Profile linked to auth.users)
create table if not exists public.users (
  id serial primary key,
  auth_id uuid references auth.users(id) on delete cascade unique,
  nama varchar(255) not null,
  email varchar(255) not null,
  role varchar(50) default 'siswa' check (role in ('siswa', 'admin')),
  created_at timestamp with time zone default now()
);

-- 2. Students Table
create table if not exists public.students (
  id serial primary key,
  user_id integer references public.users(id) on delete cascade unique,
  nama_lengkap varchar(255) not null,
  nisn varchar(15) not null,
  no_kk varchar(20) not null,
  nik varchar(20) not null,
  sekolah_asal varchar(255) not null,
  alamat text not null,
  tanggal_lahir date not null,
  jenis_kelamin varchar(20) check (jenis_kelamin in ('Laki-laki', 'Perempuan')),
  no_hp varchar(20) not null,
  is_verified boolean default false,
  created_at timestamp with time zone default now()
);

-- 3. Student Scores Table
create table if not exists public.student_scores (
  id serial primary key,
  student_id integer references public.students(id) on delete cascade unique,
  matematika numeric(5,2) not null check (matematika >= 0 and matematika <= 100),
  bahasa_indonesia numeric(5,2) not null check (bahasa_indonesia >= 0 and bahasa_indonesia <= 100),
  bahasa_inggris numeric(5,2) not null check (bahasa_inggris >= 0 and bahasa_inggris <= 100),
  ipa numeric(5,2) not null check (ipa >= 0 and ipa <= 100),
  ips numeric(5,2) not null check (ips >= 0 and ips <= 100),
  rata_rata numeric(5,2) not null
);

-- 4. Documents Table
create table if not exists public.documents (
  id serial primary key,
  student_id integer references public.students(id) on delete cascade,
  nama_file varchar(255) not null,
  file_url text not null,
  jenis_file varchar(50) not null check (jenis_file in ('foto', 'kk', 'akta', 'ijazah_skl'))
);

-- 5. Registrations Table
create table if not exists public.registrations (
  id serial primary key,
  student_id integer references public.students(id) on delete cascade unique,
  nomor_pendaftaran varchar(50) not null unique,
  peringkat integer,
  status varchar(50) default 'Menunggu seleksi' check (status in ('Menunggu seleksi', 'Diterima', 'Tidak diterima')),
  created_at timestamp with time zone default now()
);

-- 6. Settings Table
create table if not exists public.settings (
  id serial primary key,
  nama_sekolah varchar(255) not null default 'SMA Negeri 1 PPDB',
  jumlah_kuota integer not null default 5,
  total_pendaftar integer not null default 0,
  total_diterima integer not null default 0,
  total_tidak_diterima integer not null default 0
);

-- Seed initial settings row
insert into public.settings (id, nama_sekolah, jumlah_kuota)
values (1, 'SMA Negeri 1 PPDB', 5)
on conflict (id) do nothing;

-----------------------------------------------------------
-- TRIGGERS & FUNCTIONS
-----------------------------------------------------------

-- Trigger 1: Auto-create User Profile on Sign Up
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.users (auth_id, nama, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nama', 'Siswa Baru'),
    new.email,
    coalesce(new.raw_user_meta_data->>'role', 'siswa')
  );
  return new;
end;
$$ language plpgsql security definer;

-- Drop trigger if exists
drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- Trigger 2: Auto-calculate Average Scores
create or replace function public.calculate_average_score()
returns trigger as $$
begin
  new.rata_rata := round((new.matematika + new.bahasa_indonesia + new.bahasa_inggris + new.ipa + new.ips) / 5.0, 2);
  return new;
end;
$$ language plpgsql;

-- Drop trigger if exists
drop trigger if exists on_scores_upsert on public.student_scores;

create trigger on_scores_upsert
  before insert or update on public.student_scores
  for each row execute function public.calculate_average_score();


-- Trigger 3: Recalculate Rankings and Statuses
create or replace function public.recalculate_rankings()
returns trigger as $$
declare
  v_kuota integer;
  r record;
  v_rank integer := 1;
  v_settings_id integer;
begin
  -- Get active settings ID and quota
  select id, coalesce(jumlah_kuota, 5) into v_settings_id, v_kuota from public.settings limit 1;
  
  if v_settings_id is null then
    insert into public.settings (nama_sekolah, jumlah_kuota) 
    values ('SMA Negeri 1 PPDB', 5) 
    returning id, jumlah_kuota into v_settings_id, v_kuota;
  end if;

  -- 1. Reset rankings and statuses of students with NO scores yet to "Menunggu seleksi"
  update public.registrations
  set peringkat = null,
      status = 'Menunggu seleksi'
  where student_id not in (select student_id from public.student_scores);

  -- 2. Recalculate ranks for students WHO DO have scores
  -- Sorted by average score DESC, then registration date ASC (tie breaker)
  for r in 
    select reg.id
    from public.registrations reg
    join public.students s on reg.student_id = s.id
    join public.student_scores sc on s.id = sc.student_id
    order by sc.rata_rata desc, reg.created_at asc
  loop
    update public.registrations
    set peringkat = v_rank,
        status = case when v_rank <= v_kuota then 'Diterima' else 'Tidak diterima' end
    where id = r.id;
    
    v_rank := v_rank + 1;
  end loop;

  -- 3. Update dashboard metrics in Settings table
  update public.settings
  set total_pendaftar = (select count(*) from public.registrations),
      total_diterima = (select count(*) from public.registrations where status = 'Diterima'),
      total_tidak_diterima = (select count(*) from public.registrations where status = 'Tidak diterima')
  where id = v_settings_id;

  return null;
end;
$$ language plpgsql;

-- Bind rankings trigger to database events
drop trigger if exists trigger_recalculate_scores on public.student_scores;
create trigger trigger_recalculate_scores
  after insert or update or delete on public.student_scores
  for each statement execute function public.recalculate_rankings();

drop trigger if exists trigger_recalculate_registrations on public.registrations;
create trigger trigger_recalculate_registrations
  after insert or delete on public.registrations
  for each statement execute function public.recalculate_rankings();

drop trigger if exists trigger_recalculate_settings on public.settings;
create trigger trigger_recalculate_settings
  after update of jumlah_kuota on public.settings
  for each row
  when (old.jumlah_kuota is distinct from new.jumlah_kuota)
  execute function public.recalculate_rankings();

-----------------------------------------------------------
-- ROW LEVEL SECURITY (RLS) POLICIES
-----------------------------------------------------------

-- Enable RLS on all tables
alter table public.users enable row level security;
alter table public.students enable row level security;
alter table public.student_scores enable row level security;
alter table public.documents enable row level security;
alter table public.registrations enable row level security;
alter table public.settings enable row level security;

-- Helper Function to check if user is admin (using security definer to avoid recursion)
create or replace function public.is_admin()
returns boolean as $$
begin
  return exists (
    select 1 from public.users
    where auth_id = auth.uid() and role = 'admin'
  );
end;
$$ language plpgsql security definer;

-- USERS POLICIES
drop policy if exists "Users can view own profile" on public.users;
create policy "Users can view own profile" on public.users
  for select using (auth_id = auth.uid() or public.is_admin());

drop policy if exists "Users can update own profile" on public.users;
create policy "Users can update own profile" on public.users
  for update using (auth_id = auth.uid() or public.is_admin());

drop policy if exists "Users can insert own profile" on public.users;
create policy "Users can insert own profile" on public.users
  for insert with check (auth_id = auth.uid());

-- STUDENTS POLICIES
drop policy if exists "Students can view own profile" on public.students;
create policy "Students can view own profile" on public.students
  for select using (user_id in (select id from public.users where auth_id = auth.uid()) or public.is_admin());

drop policy if exists "Students can insert own profile" on public.students;
create policy "Students can insert own profile" on public.students
  for insert with check (user_id in (select id from public.users where auth_id = auth.uid()));

drop policy if exists "Students can update own profile" on public.students;
create policy "Students can update own profile" on public.students
  for update using (user_id in (select id from public.users where auth_id = auth.uid()) or public.is_admin());

-- STUDENT SCORES POLICIES
drop policy if exists "Students can view own scores" on public.student_scores;
create policy "Students can view own scores" on public.student_scores
  for select using (student_id in (select id from public.students where user_id in (select id from public.users where auth_id = auth.uid())) or public.is_admin());

drop policy if exists "Students can insert own scores" on public.student_scores;
create policy "Students can insert own scores" on public.student_scores
  for insert with check (student_id in (select id from public.students where user_id in (select id from public.users where auth_id = auth.uid())));

drop policy if exists "Students can update own scores" on public.student_scores;
create policy "Students can update own scores" on public.student_scores
  for update using (student_id in (select id from public.students where user_id in (select id from public.users where auth_id = auth.uid())) or public.is_admin());

-- DOCUMENTS POLICIES
drop policy if exists "Students can view own documents" on public.documents;
create policy "Students can view own documents" on public.documents
  for select using (student_id in (select id from public.students where user_id in (select id from public.users where auth_id = auth.uid())) or public.is_admin());

drop policy if exists "Students can upload own documents" on public.documents;
create policy "Students can upload own documents" on public.documents
  for insert with check (student_id in (select id from public.students where user_id in (select id from public.users where auth_id = auth.uid())));

drop policy if exists "Students can delete own documents" on public.documents;
create policy "Students can delete own documents" on public.documents
  for delete using (student_id in (select id from public.students where user_id in (select id from public.users where auth_id = auth.uid())) or public.is_admin());

-- REGISTRATIONS POLICIES
drop policy if exists "Students can view own registration" on public.registrations;
create policy "Students can view own registration" on public.registrations
  for select using (student_id in (select id from public.students where user_id in (select id from public.users where auth_id = auth.uid())) or public.is_admin());

drop policy if exists "Students can create own registration" on public.registrations;
create policy "Students can create own registration" on public.registrations
  for insert with check (student_id in (select id from public.students where user_id in (select id from public.users where auth_id = auth.uid())));

drop policy if exists "Admins can update registrations" on public.registrations;
create policy "Admins can update registrations" on public.registrations
  for update using (public.is_admin());

-- SETTINGS POLICIES
drop policy if exists "All authenticated users can view settings" on public.settings;
create policy "All authenticated users can view settings" on public.settings
  for select using (auth.role() = 'authenticated');

drop policy if exists "Admins can update settings" on public.settings;
create policy "Admins can update settings" on public.settings
  for update using (public.is_admin());

-----------------------------------------------------------
-- REALTIME ENABLEMENT
-----------------------------------------------------------
begin;
  -- Remove tables if they already exist in publication to avoid duplicate errors
  alter publication supabase_realtime remove table public.registrations;
  alter publication supabase_realtime remove table public.settings;
  alter publication supabase_realtime remove table public.students;
  alter publication supabase_realtime remove table public.student_scores;
exception when others then
  -- Do nothing if publication doesn't exist or table not in it
end;

alter publication supabase_realtime add table public.registrations;
alter publication supabase_realtime add table public.settings;
alter publication supabase_realtime add table public.students;
alter publication supabase_realtime add table public.student_scores;

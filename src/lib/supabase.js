import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isConfigured = 
  supabaseUrl && 
  supabaseAnonKey && 
  !supabaseUrl.includes('replace-with-your') && 
  !supabaseAnonKey.includes('replace-with-your');

if (!isConfigured) {
  console.warn(
    'Supabase credentials are missing or using placeholder values. Please check your .env file.'
  );
}

export const supabase = createClient(
  isConfigured ? supabaseUrl : 'https://placeholder-url.supabase.co', 
  isConfigured ? supabaseAnonKey : 'placeholder-anon-key'
);

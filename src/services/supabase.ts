import { createClient, SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { isLocalMode } from '../config/mode';

const SESSION_KEY = 'tracker-session';

// Readable while the phone is locked, so a token refresh then doesn't fail.
const keychainOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };

const ExpoSecureStoreAdapter = {
  getItem: (key: string) => SecureStore.getItemAsync(key, keychainOptions),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value, keychainOptions),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key, keychainOptions),
};

export const supabase: SupabaseClient | null = isLocalMode
  ? null
  : createClient(
      process.env.EXPO_PUBLIC_SUPABASE_URL!,
      process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
      {
        auth: {
          storage: ExpoSecureStoreAdapter,
          storageKey: SESSION_KEY,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      }
    );

/**
 * Whether the user has signed in on this device. Unlike `auth.getSession()`, this never uses the
 * network: that call waits to refresh an expired session, and reports none if it can't.
 */
export async function hasStoredSession(): Promise<boolean> {
  return (await ExpoSecureStoreAdapter.getItem(SESSION_KEY)) !== null;
}

'use client';

import { useEffect, useState, useCallback } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  type ClubSettings,
  DEFAULT_PUBLIC_IDENTITY,
  hasValidBankDetails,
} from '@/modules/admin/settings-schema';

export function useClubSettings() {
  const [settings, setSettings] = useState<ClubSettings>(DEFAULT_PUBLIC_IDENTITY);
  const [loading, setLoading] = useState(true);
  const [bankAvailable, setBankAvailable] = useState(false);

  const load = useCallback(async () => {
    try {
      const supabase = createClient() as unknown as {
        from: (t: string) => {
          select: (cols: string) => {
            eq: (col: string, val: number) => {
              maybeSingle: () => Promise<{ data: ClubSettings | null; error: { message: string } | null }>;
            };
          };
        };
      };

      const { data, error } = await supabase
        .from('sbc_club_settings')
        .select('id, club_name, club_subtitle, affiliation_text, bce_number, rpm_text, address_full, phone, email, bank_name, bank_iban, updated_at')
        .eq('id', 1)
        .maybeSingle();

      if (!error && data) {
        setSettings(data);
        setBankAvailable(hasValidBankDetails(data));
      } else {
        setBankAvailable(false);
      }
    } catch {
      setBankAvailable(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { settings, loading, bankAvailable, refresh: load };
}

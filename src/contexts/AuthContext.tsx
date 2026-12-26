'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { MemberProfile } from '@/types/models';
import { isSuperAdmin as checkSuperAdmin } from '@/modules/admin/permissions';

export interface PendingOfficialDocNotice {
  id: string;
  slug: 'roi' | 'charte_bienveillance';
  title: string;
  version: number;
  changeSummary: string | null;
  requiresRevalidation: boolean;
}

export interface AuthContextType {
  user: User | null;
  profile: MemberProfile | null;
  loading: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  hasAcceptedAgreements: boolean;
  roiNeedsRevalidation: boolean;
  pendingDocuments: PendingOfficialDocNotice[];
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [pendingDocuments, setPendingDocuments] = useState<PendingOfficialDocNotice[]>([]);
  const [documentsCheckFailed, setDocumentsCheckFailed] = useState<boolean>(false);

  const supabase = useMemo(() => createClient(), []);

  const fetchPendingDocuments = useCallback(async (userId: string): Promise<{ items: PendingOfficialDocNotice[]; failed: boolean }> => {
    try {
      const { data: docs, error } = await supabase
        .from('public_official_documents')
        .select('id, slug, title, current_version, change_summary, requires_revalidation');

      if (error) {
        // Tolère uniquement l'absence de migration en cours de déploiement (42P01 / PGRST205)
        const isMissingView = error.code === '42P01' || error.code === 'PGRST205';
        return { items: [], failed: !isMissingView };
      }

      if (!docs || docs.length === 0) return { items: [], failed: false };

      const { data: acceptances, error: accErr } = await supabase
        .from('official_document_acceptances')
        .select('document_id, version')
        .eq('user_id', userId);

      if (accErr) {
        return { items: [], failed: true };
      }

      const acceptedKeys = new Set(
        (acceptances || []).map((a) => `${a.document_id}:${a.version}`)
      );

      const items = (docs as Array<{
        id: string;
        slug: 'roi' | 'charte_bienveillance';
        title: string;
        current_version: number;
        change_summary: string | null;
        requires_revalidation: boolean;
      }>)
        .filter((d) => !acceptedKeys.has(`${d.id}:${d.current_version}`))
        .map((d) => ({
          id: d.id,
          slug: d.slug,
          title: d.title,
          version: d.current_version,
          changeSummary: d.change_summary,
          requiresRevalidation: d.requires_revalidation,
        }));

      return { items, failed: false };
    } catch {
      return { items: [], failed: true };
    }
  }, [supabase]);

  const fetchProfile = useCallback(async (userId: string): Promise<MemberProfile | null> => {
    try {
      const { data, error } = await supabase
        .from('sbc_members')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        console.error('Erreur chargement profil auth:', error.message);
        return null;
      }
      return (data as MemberProfile) || null;
    } catch (err) {
      console.error('Erreur inattendue chargement profil:', err);
      return null;
    }
  }, [supabase]);

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        setUser(session.user);
        const [memberProf, pending] = await Promise.all([
          fetchProfile(session.user.id),
          fetchPendingDocuments(session.user.id),
        ]);
        setProfile(memberProf);
        setPendingDocuments(pending.items);
        setDocumentsCheckFailed(pending.failed);
      } else {
        setUser(null);
        setProfile(null);
        setPendingDocuments([]);
        setDocumentsCheckFailed(false);
      }
    } catch (err) {
      console.error('Erreur refresh auth:', err);
      setUser(null);
      setProfile(null);
      setPendingDocuments([]);
      setDocumentsCheckFailed(false);
    } finally {
      setLoading(false);
    }
  }, [supabase, fetchProfile, fetchPendingDocuments]);

  useEffect(() => {
    let isMounted = true;

    async function initAuth() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!isMounted) return;

        if (session?.user) {
          setUser(session.user);
          const [prof, pending] = await Promise.all([
            fetchProfile(session.user.id),
            fetchPendingDocuments(session.user.id),
          ]);
          if (isMounted) {
            setProfile(prof);
            setPendingDocuments(pending.items);
            setDocumentsCheckFailed(pending.failed);
          }
        } else {
          setUser(null);
          setProfile(null);
          setPendingDocuments([]);
          setDocumentsCheckFailed(false);
        }
      } catch (err) {
        console.error('Erreur initialisation auth:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    initAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!isMounted) return;
      if (session?.user) {
        setUser(session.user);
        const [prof, pending] = await Promise.all([
          fetchProfile(session.user.id),
          fetchPendingDocuments(session.user.id),
        ]);
        if (isMounted) {
          setProfile(prof);
          setPendingDocuments(pending.items);
          setDocumentsCheckFailed(pending.failed);
        }
      } else {
        setUser(null);
        setProfile(null);
        setPendingDocuments([]);
        setDocumentsCheckFailed(false);
      }
      if (isMounted) setLoading(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [supabase, fetchProfile, fetchPendingDocuments]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    setPendingDocuments([]);
    setDocumentsCheckFailed(false);
  }, [supabase]);

  const isSuper = useMemo(() => {
    return checkSuperAdmin(user?.email);
  }, [user?.email]);

  const isAdmin = useMemo(() => {
    return isSuper || profile?.role === 'admin';
  }, [isSuper, profile?.role]);

  const roiNeedsRevalidation = useMemo(() => {
    return documentsCheckFailed || pendingDocuments.some((d) => d.slug === 'roi' && d.requiresRevalidation);
  }, [documentsCheckFailed, pendingDocuments]);

  const hasAcceptedAgreements = useMemo(() => {
    if (!profile) return false;
    return Boolean(profile.roi_accepted && profile.insurance_ack && !roiNeedsRevalidation);
  }, [profile?.roi_accepted, profile?.insurance_ack, roiNeedsRevalidation]);

  const contextValue = useMemo<AuthContextType>(() => ({
    user,
    profile,
    loading,
    isAdmin,
    isSuperAdmin: isSuper,
    hasAcceptedAgreements,
    roiNeedsRevalidation,
    pendingDocuments,
    refresh,
    signOut,
  }), [user, profile, loading, isAdmin, isSuper, hasAcceptedAgreements, roiNeedsRevalidation, pendingDocuments, refresh, signOut]);

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth doit être utilisé à l\'intérieur d\'un AuthProvider');
  }
  return context;
}

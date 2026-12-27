"use client";
import { useCallback, useEffect, useState } from "react";
import { DEFAULT_PROFILE } from "@/lib/routing/profiles";
import type { UserProfile } from "@/lib/routing/types";

const KEY = "accessmap.profile.v1";

/** Kullanıcı profili tarayıcıda (localStorage) saklanır – hesap gerektirmez, kişisel veri sunucuya kaydedilmez. */
export function useProfile() {
  const [profile, setProfileState] = useState<UserProfile>(DEFAULT_PROFILE);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setProfileState({ ...DEFAULT_PROFILE, ...JSON.parse(raw) });
    } catch {}
    setLoaded(true);
  }, []);
  const setProfile = useCallback((p: UserProfile) => {
    setProfileState(p);
    try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {}
  }, []);
  return { profile, setProfile, loaded };
}

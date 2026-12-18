import { createContext, useCallback, useContext, useEffect, useState, ReactNode, useMemo } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { detectRegionDefaults } from "@/lib/region";
import { buildAuthCallbackUrl } from "@/lib/authCallback";
import { getAuthOrigin } from "@/lib/siteUrl";

type AppRole = "admin" | "seller" | "buyer";

interface Profile {
  id: string;
  user_id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  is_verified: boolean;
  
  is_banned: boolean;
  is_frozen: boolean;
  is_approved: boolean;
  country: string | null;
  preferred_currency: string | null;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  role: AppRole | null;
  loading: boolean;
  signUp: (email: string, password: string, fullName: string, role: AppRole, redirectTo?: string | null) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refetchProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const rolePriority: AppRole[] = ["admin", "seller", "buyer"];

function pickPrimaryRole(rows: { role: string }[] | null | undefined): AppRole | null {
  const roles = rows?.map(row => row.role as AppRole) ?? [];
  return rolePriority.find(candidate => roles.includes(candidate)) ?? null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchUserData = useCallback(async (currentUser: User) => {
    try {
      const userId = currentUser.id;
      let [profileRes, rolesRes] = await Promise.all([
        supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", userId),
      ]);

      // Role/profile provisioning: never block UI if this fails.
      // Also: if your project already has user_roles (e.g. you manually added 'admin'),
      // we should not keep retrying an RPC that may fail with 400.
      if ((!profileRes.data || !rolesRes.data || rolesRes.data.length === 0) && !role) {
        try {
           
          await (supabase.rpc as any)("ensure_user_profile");
          [profileRes, rolesRes] = await Promise.all([
            supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle(),
            supabase.from("user_roles").select("role").eq("user_id", userId),
          ]);
        } catch (e) {
          console.error("ensure_user_profile failed:", e);
        }
      }

      setProfile((profileRes.data as Profile) ?? null);

      // Role resolution: prefer admin over everything.
      // If role rows are missing/empty due to RLS or partial reads, do NOT default to buyer.
      // Keep role=null so ProtectedRoute/RoleRedirect won't incorrectly send admins to buyer.
      const resolved = pickPrimaryRole(rolesRes.data);
      setRole(resolved ?? null);

      const userCountry = (currentUser.user_metadata?.country as string | undefined)?.toUpperCase() || null;
      const userCurrencyMeta = (currentUser.user_metadata?.preferred_currency as string | undefined) || (currentUser.user_metadata?.currency as string | undefined);
      const userCurrency = userCurrencyMeta?.toUpperCase() || null;
      const profileData = profileRes.data as Profile | null;
      const missingCountry = profileData && !profileData.country;
      if (missingCountry && userCountry) {
        const payload: Database["public"]["Tables"]["profiles"]["Update"] = { country: userCountry };
        if (userCurrency) payload.preferred_currency = userCurrency;
        await supabase.from("profiles").update(payload).eq("user_id", userId);
      }
      if (userCountry) localStorage.setItem("preferred_country", userCountry);
      if (userCurrency) localStorage.setItem("preferred_currency", userCurrency);
    } catch (e) {
      console.error("Error fetching user data:", e);
      setProfile(null);
      setRole(null);
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        setSession(session);
        setUser(session?.user ?? null);

        if (session?.user) {
          setLoading(true);
          setTimeout(() => fetchUserData(session.user), 0);
        } else {
          setProfile(null);
          setRole(null);
          setLoading(false);
        }
      }
    );

    supabase.auth.getSession().then(async ({ data: { session }, error }) => {
      if (error) throw error;
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        // Do not keep an expired token in storage and send it with public requests.
        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError || !userData.user) throw userError || new Error("Session is no longer valid");
        fetchUserData(userData.user);
      } else {
        setLoading(false);
      }
    }).catch(async () => {
      await supabase.auth.signOut({ scope: "local" });
      setUser(null);
      setSession(null);
      setProfile(null);
      setRole(null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, [fetchUserData]);

  const signUp = useCallback(async (email: string, password: string, fullName: string, selectedRole: AppRole, redirectTo?: string | null) => {
    const { country, currency } = detectRegionDefaults();
    localStorage.setItem("preferred_country", country);
    localStorage.setItem("preferred_currency", currency);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, role: selectedRole, country, preferred_currency: currency },
        emailRedirectTo: buildAuthCallbackUrl(getAuthOrigin(), redirectTo),
      },
    });

    if (error) return { error: error.message };

    return { error: null };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    return { error: null };
  }, []);

  const refetchProfile = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    await fetchUserData(user);
  }, [fetchUserData, user]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
    setRole(null);
    setLoading(false);
  }, []);

  const value = useMemo(() => ({ 
    user, 
    session, 
    profile, 
    role, 
    loading, 
    signUp, 
    signIn, 
    signOut, 
    refetchProfile 
  }), [user, session, profile, role, loading, signUp, signIn, signOut, refetchProfile]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}

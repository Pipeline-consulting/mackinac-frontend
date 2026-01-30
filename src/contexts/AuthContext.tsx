
import { createContext, useContext, useState, ReactNode, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { supabase } from "../lib/supabase";
import type { User as SupabaseUser } from '@supabase/supabase-js';

const MOBILE_BREAKPOINT = 768;

interface User {
  id: string;
  name: string;
  email: string;
  role: string; // For backward compatibility
  roles: string[]; // New: array of roles from user_roles table
  avatar_url?: string;
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, name?: string) => Promise<void>;
  logout: () => void;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  updateUser: (updates: Partial<User>) => void;
  isAuthenticated: boolean;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [initialSessionChecked, setInitialSessionChecked] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [lastHandledUserId, setLastHandledUserId] = useState<string | null>(null);

  useEffect(() => {
    // Get initial session
    const getInitialSession = async () => {
      if (isInitializing) {
        console.log('Already initializing, skipping...');
        return;
      }
      
      setIsInitializing(true);
      try {
        console.log('Getting initial session...');
        
        const { data: { session } } = await supabase.auth.getSession();
        
        console.log('Session result:', session ? 'Found session' : 'No session');
        
        if (session?.user) {
          console.log('User found, handling session...');
          await handleUserSession(session.user);
          
          // If user has a valid session and is on login page, redirect appropriately
          if (location.pathname === "/login") {
            const isMobile = window.innerWidth < MOBILE_BREAKPOINT;
            navigate(isMobile ? "/ai-notes" : "/chat");
          }
        } else {
          console.log('No session found, setting unauthenticated state');
          setUser(null);
          setIsAuthenticated(false);
          
          // If no session and not on login, reset-password, setup-account, or verify-otp page, redirect to login
          if (location.pathname !== "/login" && location.pathname !== "/reset-password" && location.pathname !== "/setup-account" && location.pathname !== "/verify-otp") {
            navigate("/login");
          }
        }
      } catch (error) {
        console.error('Error getting session:', error);
        setUser(null);
        setIsAuthenticated(false);
        
        // On error, redirect to login if not already there or on reset-password, setup-account, or verify-otp page
        if (location.pathname !== "/login" && location.pathname !== "/reset-password" && location.pathname !== "/setup-account" && location.pathname !== "/verify-otp") {
          navigate("/login");
        }
      } finally {
        console.log('Setting loading to false');
        setLoading(false);
        setInitialSessionChecked(true);
        setIsInitializing(false);
      }
    };

    getInitialSession();

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      // Skip auth state changes during initial session check
      if (!initialSessionChecked) {
        console.log('Skipping auth state change during initial session check');
        return;
      }

      console.log('Auth state change:', event, session ? 'has session' : 'no session');

      if (event === 'SIGNED_OUT') {
        setUser(null);
        setIsAuthenticated(false);
        setLoading(false);
        setLastHandledUserId(null);
        navigate("/login");
        return;
      }

      if (session?.user) {
        // Skip handling auth events during password recovery, account setup, and OTP verification flow
        if (event === 'PASSWORD_RECOVERY' || (event === 'USER_UPDATED' && location.pathname === '/reset-password') || location.pathname === '/setup-account' || location.pathname === '/verify-otp') {
          console.log('[AuthContext] Skipping auth handling during password recovery, account setup, or OTP verification flow');
          return;
        }
        
        // Deduplication: Skip if we've already handled this user in this session
        if (session.user.id === lastHandledUserId && event !== 'USER_UPDATED') {
          console.log('[AuthContext] Skipping duplicate session handling for user:', session.user.id);
          return;
        }

        await handleUserSession(session.user);

        // Only navigate if we're currently on login page
        if (location.pathname === "/login") {
          const isMobile = window.innerWidth < MOBILE_BREAKPOINT;
          navigate(isMobile ? "/ai-notes" : "/chat");
        }
      } else {
        setUser(null);
        setIsAuthenticated(false);
        setLoading(false);
        if (location.pathname !== "/login" && location.pathname !== "/reset-password" && location.pathname !== "/setup-account" && location.pathname !== "/verify-otp") {
          navigate("/login");
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [navigate, location.pathname, initialSessionChecked]);

  const handleUserSession = async (supabaseUser: SupabaseUser) => {
    try {
      console.log('Handling user session for:', supabaseUser.email);
      let profile = null;
      
      // Try to fetch profile - make it optional and fast
      try {
        console.log('Attempting to fetch profile for user:', supabaseUser.id);
        
        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', supabaseUser.id)
          .single();

        if (profileError) {
          console.log('Profile fetch error:', profileError.message);
        } else {
          profile = profileData;
          console.log('Profile fetched successfully:', profile);
        }
      } catch (profileFetchError) {
        console.log('Profile fetch failed:', profileFetchError);
        // Continue without profile - this is not critical
      }

      // Fetch user roles from user_roles table
      let userRoles: string[] = [];
      try {
        console.log('Fetching user roles from user_roles table');
        const { data: rolesData, error: rolesError } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', supabaseUser.id);

        if (rolesError) {
          console.error('Error fetching user roles:', rolesError);
        } else {
          userRoles = rolesData?.map(r => r.role) || [];
          console.log('User roles:', userRoles);
        }
      } catch (rolesError) {
        console.error('Failed to fetch user roles:', rolesError);
      }

      // Determine display role for backward compatibility
      const isAdmin = userRoles.includes('admin');
      const displayRole = isAdmin ? 'Admin' : 'Member';

      const user: User = {
        id: supabaseUser.id,
        email: supabaseUser.email || '',
        name: profile?.name || supabaseUser.user_metadata?.name || supabaseUser.email?.split('@')[0] || 'User',
        role: displayRole, // For backward compatibility
        roles: userRoles, // New roles array
        avatar_url: profile?.avatar_url || supabaseUser.user_metadata?.avatar_url,
      };

      console.log('Setting user with roles:', user);
      setUser(user);
      setIsAuthenticated(true);
      setLoading(false);
      setLastHandledUserId(supabaseUser.id);
    } catch (error) {
      console.error('Error in handleUserSession:', error);
      // Fallback to basic user
      const user: User = {
        id: supabaseUser.id,
        email: supabaseUser.email || '',
        name: supabaseUser.user_metadata?.name || supabaseUser.email?.split('@')[0] || 'User',
        role: 'Member',
        roles: ['user'], // Default role
      };
      console.log('Setting fallback user:', user);
      setUser(user);
      setIsAuthenticated(true);
      setLoading(false);
      setLastHandledUserId(supabaseUser.id);
    }
  };

  const login = async (email: string, password: string): Promise<void> => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      throw new Error(error.message);
    }

    // Navigation will be handled by the auth state change listener
  };

  const signup = async (email: string, password: string, name?: string): Promise<void> => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          name: name || email.split('@')[0],
        },
      },
    });

    if (error) {
      throw new Error(error.message);
    }

    // If user is created but needs email confirmation
    if (data.user && !data.user.email_confirmed_at) {
      throw new Error('Please check your email to verify your account before signing in.');
    }
  };

  const updateUser = (updates: Partial<User>) => {
    if (user) {
      setUser({ ...user, ...updates });
    }
  };

  const logout = async () => {
    try {
      console.log('Initiating logout...');
      
      // Clear local state first
      setUser(null);
      setIsAuthenticated(false);
      
      // Sign out from Supabase
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error('Error logging out from Supabase:', error);
        // Still proceed with logout even if Supabase logout fails
      }
      
      console.log('Logout successful, navigating to login...');
      navigate("/login");
    } catch (error) {
      console.error('Unexpected error during logout:', error);
      
      // Force logout even if there's an error
      setUser(null);
      setIsAuthenticated(false);
      navigate("/login");
      
      throw error; // Re-throw so the UI can handle it
    }
  };

  const resetPassword = async (email: string): Promise<void> => {
    // Send custom password reset email via edge function
    // The edge function will generate the reset link using Supabase Admin API
    const { data, error } = await supabase.functions.invoke('send-password-reset', {
      body: { email }
    });

    // Check for errors in both the response error and data.error fields
    if (error) {
      throw new Error(error.message || 'Failed to send password reset email');
    }
    
    if (data?.error) {
      throw new Error(data.error || 'Failed to send password reset email');
    }
  };

  const updatePassword = async (newPassword: string): Promise<void> => {
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      throw new Error(error.message);
    }
  };

  return (
    <AuthContext.Provider value={{ user, login, signup, logout, resetPassword, updatePassword, updateUser, isAuthenticated, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

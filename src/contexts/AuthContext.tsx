
import { createContext, useContext, useState, ReactNode, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { supabase } from "../lib/supabase";
import type { User as SupabaseUser } from '@supabase/supabase-js';

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  avatar_url?: string;
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, name?: string) => Promise<void>;
  logout: () => void;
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
          
          // If user has a valid session and is on login page, redirect to chat
          if (location.pathname === "/login") {
            navigate("/chat");
          }
        } else {
          console.log('No session found, setting unauthenticated state');
          setUser(null);
          setIsAuthenticated(false);
          
          // If no session and not on login page, redirect to login
          if (location.pathname !== "/login") {
            navigate("/login");
          }
        }
      } catch (error) {
        console.error('Error getting session:', error);
        setUser(null);
        setIsAuthenticated(false);
        
        // On error, redirect to login if not already there
        if (location.pathname !== "/login") {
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
        // Deduplication: Skip if we've already handled this user in this session
        if (session.user.id === lastHandledUserId && event !== 'USER_UPDATED') {
          console.log('[AuthContext] Skipping duplicate session handling for user:', session.user.id);
          return;
        }

        await handleUserSession(session.user);

        // Only navigate to chat if we're currently on login page
        if (location.pathname === "/login") {
          navigate("/chat");
        }
      } else {
        setUser(null);
        setIsAuthenticated(false);
        setLoading(false);
        if (location.pathname !== "/login") {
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

      // Handle invited users - get role from user_metadata if no profile exists
      let userRole = profile?.role || 'Member'; // Default to Member instead of 'user'
      
      if (!profile && supabaseUser.user_metadata?.role) {
        userRole = supabaseUser.user_metadata.role;
        
        // Create profile for invited user
        try {
          const { error: profileError } = await supabase
            .from('profiles')
            .upsert({
              id: supabaseUser.id,
              email: supabaseUser.email,
              name: supabaseUser.user_metadata?.name || supabaseUser.email?.split('@')[0] || 'User',
              role: userRole,
              created_at: new Date().toISOString(),
            });
          
          if (profileError) {
            console.error('Error creating profile for invited user:', profileError);
          } else {
            console.log('Created profile for invited user with role:', userRole);
          }
        } catch (profileCreateError) {
          console.error('Failed to create profile:', profileCreateError);
        }
      }

      const user: User = {
        id: supabaseUser.id,
        email: supabaseUser.email || '',
        name: profile?.name || supabaseUser.user_metadata?.name || supabaseUser.email?.split('@')[0] || 'User',
        role: userRole,
        avatar_url: profile?.avatar_url || supabaseUser.user_metadata?.avatar_url,
      };

      console.log('Setting user:', user);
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
        role: supabaseUser.user_metadata?.role || 'Member',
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

  return (
    <AuthContext.Provider value={{ user, login, signup, logout, updateUser, isAuthenticated, loading }}>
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

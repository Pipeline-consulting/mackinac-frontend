import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { toast } from "sonner";
import { Alert, AlertDescription } from "../components/ui/alert";
import { AlertCircle } from "lucide-react";

export default function SetupAccountPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [validSession, setValidSession] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    // Check if we have a valid recovery session from invite
    const checkSession = async () => {
      try {
        // Log URL parameters for debugging
        const urlParams = new URLSearchParams(window.location.search);
        const hashParams = new URLSearchParams(window.location.hash.substring(1));

        console.log('Setup account page loaded');
        console.log('URL search params:', Object.fromEntries(urlParams.entries()));
        console.log('URL hash params:', Object.fromEntries(hashParams.entries()));

        const { data: { session }, error } = await supabase.auth.getSession();

        console.log('Session check result:', {
          hasSession: !!session,
          error: error?.message,
          sessionUser: session?.user?.email
        });

        if (error) {
          console.error("Session error:", error);
          setError(`Invalid or expired invitation link: ${error.message}. Please contact your administrator.`);
          setValidSession(false);
          return;
        }

        if (!session) {
          console.error("No session found");
          setError("Invalid or expired invitation link. Please contact your administrator.");
          setValidSession(false);
          return;
        }

        // Get user email from session
        if (session.user.email) {
          console.log('Setting email from session:', session.user.email);
          setEmail(session.user.email);
        }

        console.log('Valid session found, ready for account setup');
        setValidSession(true);
      } catch (err) {
        console.error("Error checking session:", err);
        setError("Unable to verify invitation link. Please try again.");
        setValidSession(false);
      }
    };

    checkSession();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validation
    if (!name.trim()) {
      toast.error("Please enter your name");
      return;
    }

    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters long");
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      // Update password and user metadata
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
        data: {
          name: name.trim(),
        }
      });

      if (updateError) {
        throw updateError;
      }

      // Update profile with name
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { error: profileError } = await supabase
          .from('profiles')
          .upsert({
            id: user.id,
            name: name.trim(),
            email: user.email,
            updated_at: new Date().toISOString(),
          });

        if (profileError) {
          console.error("Profile update error:", profileError);
        }
      }

      toast.success("Account setup complete! Redirecting...");
      
      // Wait a moment then navigate to home
      setTimeout(() => {
        navigate("/");
      }, 1500);
    } catch (error: any) {
      toast.error(error.message || "Failed to setup account. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Show loading state while checking session
  if (validSession === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-12 bg-background">
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-8">
          <img 
            src="/lovable-uploads/logo.svg" 
            alt="Mackinac Center Logo" 
            className="w-64 h-auto"
          />
        </div>
        
        <h2 className="text-4xl font-bold mb-2 text-center">
          Welcome to Mackinac Center
        </h2>
        <p className="text-muted-foreground mb-8 text-center">
          Complete your account setup
        </p>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {validSession === false ? (
          <div className="text-center">
            <Button onClick={() => navigate("/login")} className="w-full">
              Back to Login
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <Input
                id="email"
                type="email"
                value={email}
                disabled
                className="bg-muted cursor-not-allowed"
              />
              <p className="text-xs text-muted-foreground">
                This account is being created for this email address
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="name">Full Name</Label>
              <Input
                id="name"
                type="text"
                placeholder="Enter your full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Create Password</Label>
              <Input
                id="password"
                type="password"
                placeholder="Enter your password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                disabled={loading}
                minLength={6}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm Password</Label>
              <Input
                id="confirmPassword"
                type="password"
                placeholder="Confirm your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                disabled={loading}
                minLength={6}
              />
            </div>

            <Button 
              type="submit" 
              className="w-full" 
              disabled={loading}
            >
              {loading ? "Setting up..." : "Complete Setup"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

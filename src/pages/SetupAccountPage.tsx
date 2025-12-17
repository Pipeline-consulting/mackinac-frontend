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
    // Check if we have a valid recovery session from OTP invite
    const checkSession = async () => {
      try {
        // First check for invite email from OTP flow
        const inviteEmail = sessionStorage.getItem("invite_email");
        
        if (inviteEmail) {
          setEmail(inviteEmail);
          setValidSession(true);
          return;
        }

        // Fallback: Check for regular session
        const { data: { session }, error } = await supabase.auth.getSession();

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
          setEmail(session.user.email);
        }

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
      // Check for invite email from OTP flow (new user)
      const inviteEmail = sessionStorage.getItem("invite_email");

      if (inviteEmail) {
        // New user from OTP invite - create account
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: inviteEmail,
          password: newPassword,
          options: {
            data: {
              name: name.trim(),
            },
            emailRedirectTo: `${window.location.origin}/`,
          },
        });

        if (signUpError) throw signUpError;

        // Update profile and mark setup as complete
        if (signUpData.user) {
          const { error: profileError } = await supabase
            .from('profiles')
            .upsert({
              id: signUpData.user.id,
              name: name.trim(),
              email: inviteEmail,
              setup_completed: true,
              updated_at: new Date().toISOString(),
            });

          if (profileError) {
            console.error("Profile update error:", profileError);
          }
        }

        // Clean up temp storage
        sessionStorage.removeItem("invite_email");
        
        toast.success("Account created successfully! Redirecting...");
        setTimeout(() => navigate("/"), 1500);
      } else {
        // Existing user from session - just update password
        const { error: updateError } = await supabase.auth.updateUser({
          password: newPassword,
          data: {
            name: name.trim(),
          }
        });

        if (updateError) throw updateError;

        // Update profile and mark setup as complete
        const { data: { user: currentUser } } = await supabase.auth.getUser();
        if (currentUser) {
          const { error: profileError } = await supabase
            .from('profiles')
            .upsert({
              id: currentUser.id,
              name: name.trim(),
              email: currentUser.email,
              setup_completed: true,
              updated_at: new Date().toISOString(),
            });

          if (profileError) {
            console.error("Profile update error:", profileError);
          }
        }

        toast.success("Account setup complete! Redirecting...");
        setTimeout(() => navigate("/"), 1500);
      }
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

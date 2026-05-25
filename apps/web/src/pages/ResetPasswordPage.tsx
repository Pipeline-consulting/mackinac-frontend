import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { toast } from "sonner";
import { Alert, AlertDescription } from "../components/ui/alert";
import { AlertCircle } from "lucide-react";

export default function ResetPasswordPage() {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [validSession, setValidSession] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    // Check if we have a valid recovery session or temp token
    const checkSession = async () => {
      try {
        // First check for temp token from OTP verification
        const tempToken = sessionStorage.getItem("reset_token");
        const tokenEmail = sessionStorage.getItem("reset_email");
        
        if (tempToken && tokenEmail) {
          // We have an OTP-verified session
          setValidSession(true);
          return;
        }

        // Fallback: Check for regular session
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error || !session) {
          setError("Invalid or expired password reset link. Please request a new one.");
          setValidSession(false);
          return;
        }
        
        setValidSession(true);
      } catch (err) {
        console.error("Error checking session:", err);
        setError("Unable to verify password reset link. Please try again.");
        setValidSession(false);
      }
    };

    checkSession();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validation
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
      // Check for temp token from OTP flow
      const tempToken = sessionStorage.getItem("reset_token");
      const tokenEmail = sessionStorage.getItem("reset_email");

      if (tempToken && tokenEmail) {
        // OTP flow: Use the temp token to set session and update password
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: tempToken,
          refresh_token: tempToken,
        });

        if (sessionError) {
          throw new Error("Invalid reset session. Please request a new code.");
        }

        // Now update password
        const { error: updateError } = await supabase.auth.updateUser({
          password: newPassword,
        });

        if (updateError) throw updateError;

        // Clean up temp storage
        sessionStorage.removeItem("reset_token");
        sessionStorage.removeItem("reset_email");
        
        await supabase.auth.signOut();
        toast.success("Password updated successfully! Please log in with your new password.");
        navigate("/login");
      } else {
        // Regular flow: Use existing session
        const { error } = await supabase.auth.updateUser({
          password: newPassword,
        });

        if (error) throw error;

        await supabase.auth.signOut();
        toast.success("Password updated successfully! Please log in with your new password.");
        navigate("/login");
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to update password. Please try again.");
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
          Reset Password
        </h2>
        <p className="text-muted-foreground mb-8 text-center">
          Enter your new password below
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
            <Label htmlFor="new-password">New Password</Label>
            <Input 
              id="new-password" 
              type="password" 
              placeholder="Enter new password" 
              value={newPassword} 
              onChange={e => setNewPassword(e.target.value)} 
              required 
              minLength={6}
            />
            <p className="text-xs text-muted-foreground">
              Password must be at least 6 characters
            </p>
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="confirm-password">Confirm Password</Label>
            <Input 
              id="confirm-password" 
              type="password" 
              placeholder="Confirm new password" 
              value={confirmPassword} 
              onChange={e => setConfirmPassword(e.target.value)} 
              required 
              minLength={6}
            />
          </div>
          
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Updating..." : "Update Password"}
          </Button>
        </form>
        )}
      </div>
    </div>
  );
}

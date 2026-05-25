import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

export default function OTPVerificationPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [step, setStep] = useState<"code" | "password">("code");
  const [accessToken, setAccessToken] = useState<string>("");
  const [refreshToken, setRefreshToken] = useState<string>("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const email = searchParams.get("email");
  const type = searchParams.get("type") as "password_reset" | "invite" | null;

  useEffect(() => {
    if (!email || !type) {
      toast.error("Invalid verification link");
      navigate("/login");
    }
  }, [email, type, navigate]);

  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  // Auto-submit when 6 digits are entered
  useEffect(() => {
    if (code.length === 6) {
      handleVerify();
    }
  }, [code]);

  const handleVerify = async () => {
    if (!email || !type || code.length !== 6) return;

    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("verify-otp", {
        body: { email, code, type },
      });

      // Check for HTTP-level errors (actual system failures)
      if (error) {
        console.error("Verification error:", error);
        toast.error("Unable to verify code. Please try again.");
        setCode("");
        return;
      }

      // Check for validation errors from the edge function
      if (!data.success || data.error) {
        toast.error(data.error || "Invalid verification code");
        setCode("");
        return;
      }

      toast.success("Code verified successfully!");

      // Handle different types
      if (type === "password_reset") {
        // Store both tokens and move to password step
        setAccessToken(data.access_token);
        setRefreshToken(data.refresh_token);
        setStep("password");
      } else if (type === "invite") {
        if (data.new_user) {
          // New user needs to complete signup
          sessionStorage.setItem("invite_email", email);
          navigate("/setup-account");
        } else if (data.access_token && data.refresh_token) {
          // Existing user with valid session tokens
          const { error: sessionError } = await supabase.auth.setSession({
            access_token: data.access_token,
            refresh_token: data.refresh_token,
          });

          if (sessionError) {
            console.error("Session error:", sessionError);
            toast.error("Failed to create session. Please try again.");
            return;
          }

          // Check if user needs to complete setup
          const { data: profile } = await supabase
            .from("profiles")
            .select("setup_completed")
            .eq("id", (await supabase.auth.getUser()).data.user?.id)
            .single();

          if (!profile?.setup_completed) {
            navigate("/setup-account");
          } else {
            navigate("/");
          }
        } else {
          // Fallback to setup for any edge case
          sessionStorage.setItem("invite_email", email);
          navigate("/setup-account");
        }
      }
    } catch (error: any) {
      console.error("Verification error:", error);
      toast.error(error.message || "Failed to verify code");
      setCode("");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!email || !type || resendCooldown > 0) return;

    setResendLoading(true);
    try {
      const { error } = await supabase.functions.invoke("send-otp", {
        body: { email, type },
      });

      if (error) throw error;

      toast.success("New code sent to your email");
      setResendCooldown(60);
      setCode("");
    } catch (error: any) {
      console.error("Resend error:", error);
      toast.error("Failed to resend code");
    } finally {
      setResendLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      // Set the session using both the access token and refresh token
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });

      if (sessionError) throw sessionError;

      // Update password
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) throw updateError;

      // Sign out
      await supabase.auth.signOut();

      toast.success("Password updated successfully! Please log in.");
      navigate("/login");
    } catch (error: any) {
      console.error("Password update error:", error);
      toast.error(error.message || "Failed to update password");
    } finally {
      setLoading(false);
    }
  };

  const maskEmail = (email: string) => {
    const [username, domain] = email.split("@");
    const maskedUsername = username.charAt(0) + "***" + username.charAt(username.length - 1);
    return `${maskedUsername}@${domain}`;
  };

  if (!email || !type) return null;

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-8">
        {step === "code" ? (
          <>
            <div className="text-center">
              <h1 className="text-3xl font-bold tracking-tight">Enter Verification Code</h1>
              <p className="mt-2 text-muted-foreground">
                We sent a 6-digit code to
              </p>
              <p className="font-medium">{maskEmail(email)}</p>
            </div>

            <div className="flex justify-center">
              <InputOTP
                maxLength={6}
                value={code}
                onChange={setCode}
                disabled={loading}
              >
                <InputOTPGroup>
                  <InputOTPSlot index={0} />
                  <InputOTPSlot index={1} />
                  <InputOTPSlot index={2} />
                  <InputOTPSlot index={3} />
                  <InputOTPSlot index={4} />
                  <InputOTPSlot index={5} />
                </InputOTPGroup>
              </InputOTP>
            </div>

            {loading && (
              <div className="flex items-center justify-center gap-2 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Verifying code...</span>
              </div>
            )}

            <div className="text-center space-y-4">
              <p className="text-sm text-muted-foreground">
                Code expires in 15 minutes
              </p>

              <Button
                variant="link"
                onClick={handleResend}
                disabled={resendCooldown > 0 || resendLoading}
                className="text-sm"
              >
                {resendLoading ? (
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Sending...</span>
                  </div>
                ) : resendCooldown > 0 ? (
                  `Resend code in ${resendCooldown}s`
                ) : (
                  "Resend code"
                )}
              </Button>

              <Button
                variant="ghost"
                onClick={() => navigate("/login")}
                className="w-full"
              >
                Back to login
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="text-center">
              <h1 className="text-3xl font-bold tracking-tight">Reset Your Password</h1>
              <p className="mt-2 text-muted-foreground">
                Enter your new password
              </p>
            </div>

            <form onSubmit={handleUpdatePassword} className="space-y-6">
              <div className="space-y-2">
                <label htmlFor="new-password" className="block text-sm font-medium">
                  New Password
                </label>
                <Input
                  id="new-password"
                  type="password"
                  placeholder="Enter new password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={6}
                  required
                  disabled={loading}
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="confirm-password" className="block text-sm font-medium">
                  Confirm Password
                </label>
                <Input
                  id="confirm-password"
                  type="password"
                  placeholder="Confirm new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  minLength={6}
                  required
                  disabled={loading}
                />
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Updating..." : "Update Password"}
              </Button>

              <Button
                type="button"
                variant="ghost"
                onClick={() => navigate("/login")}
                className="w-full"
              >
                Back to login
              </Button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

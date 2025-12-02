import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Checkbox } from "../components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Textarea } from "../components/ui/textarea";
import { Label } from "../components/ui/label";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [requestName, setRequestName] = useState("");
  const [requestEmail, setRequestEmail] = useState("");
  const [requestReason, setRequestReason] = useState("");
  const [isRequestDialogOpen, setIsRequestDialogOpen] = useState(false);
  const [isSignupMode, setIsSignupMode] = useState(false);
  const [name, setName] = useState("");
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetStep, setResetStep] = useState<"email" | "code" | "password">("email");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  
  const navigate = useNavigate();
  const {
    login,
    signup,
    resetPassword,
    loading: authLoading
  } = useAuth();
  const [loading, setLoading] = useState(false);
  
  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (isSignupMode) {
        await signup(email, password, name);
        toast.success("Account created successfully! Please check your email to verify your account.");
      } else {
        await login(email, password);
      }
    } catch (error: any) {
      toast.error(error.message || "An error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };
  
  const handleRequestAccess = (e: React.FormEvent) => {
    e.preventDefault();
    toast.success("Thank you! Will be in touch shortly.");
    setIsRequestDialogOpen(false);
    setRequestName("");
    setRequestEmail("");
    setRequestReason("");
  };

  const handleSendResetCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await supabase.functions.invoke('send-otp', {
        body: { email: resetEmail, type: 'password_reset' }
      });

      if (error) throw error;

      toast.success("Verification code sent! Check your email.");
      setResetStep("code");
    } catch (error: any) {
      toast.error(error.message || "Failed to send reset code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetCode.length !== 6) {
      toast.error("Please enter a valid 6-digit code");
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("verify-otp", {
        body: { email: resetEmail, code: resetCode, type: "password_reset" },
      });

      if (error) throw error;

      if (data.error) {
        toast.error(data.error);
        return;
      }

      toast.success("Code verified!");
      setResetStep("password");
    } catch (error: any) {
      toast.error(error.message || "Invalid or expired code");
    } finally {
      setLoading(false);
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
      // First verify the code again to get a session
      const { data: verifyData, error: verifyError } = await supabase.functions.invoke("verify-otp", {
        body: { email: resetEmail, code: resetCode, type: "password_reset" },
      });

      if (verifyError || verifyData.error) {
        throw new Error("Session expired. Please request a new code.");
      }

      // Set the session
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: verifyData.access_token,
        refresh_token: verifyData.access_token,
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
      
      // Reset modal state
      setIsResetDialogOpen(false);
      setResetStep("email");
      setResetEmail("");
      setResetCode("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error: any) {
      toast.error(error.message || "Failed to update password");
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.functions.invoke('send-otp', {
        body: { email: resetEmail, type: 'password_reset' }
      });

      if (error) throw error;

      toast.success("New code sent!");
      setResetCode("");
    } catch (error: any) {
      toast.error("Failed to resend code");
    } finally {
      setLoading(false);
    }
  };

  const handleResetDialogClose = (open: boolean) => {
    setIsResetDialogOpen(open);
    if (!open) {
      // Reset all state when dialog closes
      setResetStep("email");
      setResetEmail("");
      setResetCode("");
      setNewPassword("");
      setConfirmPassword("");
    }
  };
  
  return (
    <div className="flex min-h-screen">
      {/* Form side - now on the left */}
      <div className="w-3/5 flex items-center justify-center p-12">
        <div className="w-full max-w-md">
          <div className="flex justify-center mb-8">
            <img 
              src="/lovable-uploads/logo.svg" 
              alt="Mackinac Center Logo" 
              className="w-64 h-auto"
            />
          </div>
          
          <h2 className="text-4xl font-bold mb-2 text-center">
            {isSignupMode ? "Create Account" : "Welcome back"}
          </h2>
          <p className="text-mine-shaft-600 mb-8 text-center">
            {isSignupMode ? "Please enter your details to create an account" : "Please enter your details to sign in"}
          </p>
          
          <form onSubmit={handleAuth}>
            <div className="space-y-6">
              {isSignupMode && (
                <div className="space-y-2">
                  <label htmlFor="name" className="block text-sm font-medium">Name</label>
                  <Input 
                    id="name" 
                    type="text" 
                    placeholder="Enter your full name" 
                    value={name} 
                    onChange={e => setName(e.target.value)} 
                    required={isSignupMode}
                  />
                </div>
              )}
              
              <div className="space-y-2">
                <label htmlFor="email" className="block text-sm font-medium">Email</label>
                <Input id="email" type="email" placeholder="Enter your email" value={email} onChange={e => setEmail(e.target.value)} required />
              </div>
              
              <div className="space-y-2">
                <label htmlFor="password" className="block text-sm font-medium">Password</label>
                <Input 
                  id="password" 
                  type="password" 
                  placeholder={isSignupMode ? "Create a password" : "Enter your password"} 
                  value={password} 
                  onChange={e => setPassword(e.target.value)} 
                  required 
                />
              </div>
              
              {!isSignupMode && (
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Checkbox id="remember" checked={rememberMe} onCheckedChange={checked => setRememberMe(checked as boolean)} />
                    <label htmlFor="remember" className="text-sm">Remember me</label>
                  </div>
                  
                  <Dialog open={isResetDialogOpen} onOpenChange={handleResetDialogClose}>
                    <DialogTrigger asChild>
                      <button 
                        type="button"
                        className="text-sm text-primary hover:underline"
                      >
                        Forgot password?
                      </button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md">
                      <DialogHeader>
                        <DialogTitle>Reset Password</DialogTitle>
                      </DialogHeader>

                      {resetStep === "email" && (
                        <>
                          <p className="text-sm text-muted-foreground mb-4">
                            Enter your email address and we'll send you a verification code.
                          </p>
                          <form onSubmit={handleSendResetCode} className="space-y-4">
                            <div className="space-y-2">
                              <Label htmlFor="reset-email">Email</Label>
                              <Input
                                id="reset-email"
                                type="email"
                                placeholder="Enter your email"
                                value={resetEmail}
                                onChange={(e) => setResetEmail(e.target.value)}
                                required
                                disabled={loading}
                              />
                            </div>
                            <Button type="submit" className="w-full" disabled={loading}>
                              {loading ? "Sending..." : "Send Code"}
                            </Button>
                          </form>
                        </>
                      )}

                      {resetStep === "code" && (
                        <>
                          <p className="text-sm text-muted-foreground mb-4">
                            Enter the 6-digit code sent to {resetEmail}
                          </p>
                          <form onSubmit={handleVerifyCode} className="space-y-4">
                            <div className="space-y-2">
                              <Label htmlFor="reset-code">Verification Code</Label>
                              <Input
                                id="reset-code"
                                type="text"
                                placeholder="Enter 6-digit code"
                                value={resetCode}
                                onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                maxLength={6}
                                required
                                disabled={loading}
                                className="text-center text-2xl tracking-widest"
                              />
                            </div>
                            <Button type="submit" className="w-full" disabled={loading || resetCode.length !== 6}>
                              {loading ? "Verifying..." : "Verify Code"}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={handleResendCode}
                              disabled={loading}
                              className="w-full"
                            >
                              Resend Code
                            </Button>
                          </form>
                        </>
                      )}

                      {resetStep === "password" && (
                        <>
                          <p className="text-sm text-muted-foreground mb-4">
                            Enter your new password
                          </p>
                          <form onSubmit={handleUpdatePassword} className="space-y-4">
                            <div className="space-y-2">
                              <Label htmlFor="new-password">New Password</Label>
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
                              <Label htmlFor="confirm-password">Confirm Password</Label>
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
                          </form>
                        </>
                      )}
                    </DialogContent>
                  </Dialog>
                </div>
              )}
              
              <Button type="submit" className="w-full" disabled={loading || authLoading}>
                {loading ? (isSignupMode ? "Creating Account..." : "Signing in...") : (isSignupMode ? "Create Account" : "Sign in")}
              </Button>
              
              {/* <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                  setIsSignupMode(!isSignupMode);
                    setEmail("");
                    setPassword("");
                    setName("");
                  }}
                  className="text-sm text-primary hover:underline"
                >
                  {isSignupMode ? "Already have an account? Sign in" : "Don't have an account? Sign up"}
                </button>
              </div> */}
            </div>
          </form>
        </div>
      </div>

      {/* Image side - now on the right */}
      <div className="w-2/5 flex flex-col justify-start bg-mine-shaft-800 relative">
        {/* Full background image with transparency */}
        <img 
          src="/lovable-uploads/04e7d99e-a53b-455d-9775-4f174826582d.png" 
          alt="Mackinac Center Building" 
          className="absolute inset-0 w-full h-full object-cover object-center opacity-30 z-0"
        />
        
        {/* Content section with padding */}
        <div className="px-10 py-6 flex flex-col h-full bg-transparent relative z-10">
          <div className="mt-auto space-y-6">
            <div className="text-white">
              <p className="text-lg mb-4">Access Michigan's comprehensive regulatory database and stay updated with the latest policy changes.</p>
              
              <div className="space-y-3 mt-6">
                <div className="flex items-center">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span>Real-time updates</span>
                </div>
                
                <div className="flex items-center">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span>Advanced search</span>
                </div>
              </div>
            </div>
            <Dialog open={isRequestDialogOpen} onOpenChange={setIsRequestDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" className="w-full bg-transparent text-white border-white/20 hover:bg-white/10">
                  Request Access
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Request Access</DialogTitle>
                </DialogHeader>
                <p className="text-sm text-muted-foreground mb-4">
                  Access to our regulatory database is currently limited to ensure data quality and security. Please provide your information below and we'll review your request promptly.
                </p>
                <form onSubmit={handleRequestAccess} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="request-name">Name</Label>
                    <Input
                      id="request-name"
                      type="text"
                      placeholder="Enter your full name"
                      value={requestName}
                      onChange={(e) => setRequestName(e.target.value)}
                      required
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="request-email">Email</Label>
                    <Input
                      id="request-email"
                      type="email"
                      placeholder="Enter your email"
                      value={requestEmail}
                      onChange={(e) => setRequestEmail(e.target.value)}
                      required
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="request-reason">Reason for Request</Label>
                    <Textarea
                      id="request-reason"
                      placeholder="Please explain why you need access"
                      value={requestReason}
                      onChange={(e) => setRequestReason(e.target.value)}
                      required
                      className="min-h-[100px]"
                    />
                  </div>
                  
                  <Button type="submit" className="w-full">
                    Submit Request
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </div>
    </div>
  );
}

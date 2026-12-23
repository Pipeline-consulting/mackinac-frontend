import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Checkbox } from "../../components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../../components/ui/dialog";
import { Textarea } from "../../components/ui/textarea";
import { Label } from "../../components/ui/label";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { ArrowRight, Bell, Eye, EyeOff, LockKeyhole, Mail, Search, Sparkles } from "lucide-react";
import MackniacLogo from "@/assets/MackniacLogo.svg";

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
  const [showPassword, setShowPassword] = useState(false);
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  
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
    
    // Early return if fields are empty (prevents accidental submissions)
    if (!email.trim() || !password.trim()) {
      return;
    }
    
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
    e.stopPropagation(); // Prevent any event bubbling
    setLoading(true);
    try {
      const { error } = await supabase.functions.invoke('send-otp', {
        body: { email: resetEmail, type: 'password_reset' }
      });

      if (error) throw error;

      toast.success("Verification code sent! Check your email.");
      setIsResetDialogOpen(false);
      navigate(`/verify-otp?email=${encodeURIComponent(resetEmail)}&type=password_reset`);
    } catch (error: any) {
      toast.error(error.message || "Failed to send reset code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetDialogClose = (open: boolean) => {
    setIsResetDialogOpen(open);
    if (!open) {
      setResetEmail("");
    }
  };
  
  return (
    <div className="flex min-h-screen bg-background text-foreground lg:h-screen lg:overflow-hidden">
      <section className="flex w-full flex-col justify-between px-6 py-6 md:px-12 md:py-8 lg:w-[42%] lg:shrink-0">
        <header className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
            <img src={MackniacLogo} alt="" className="h-6 w-6 brightness-0 invert" />
          </span>
          <span className="text-sm font-semibold leading-tight tracking-tight">Mackinac Center<br /><span className="font-normal text-muted-foreground">Research</span></span>
        </header>

        <main className="flex flex-1 items-center justify-center py-12 lg:py-0">
          <div className="w-full max-w-[380px]">
            <h1 className="text-4xl font-medium tracking-tight md:text-[42px]" style={{ fontFamily: 'Geist, Inter, sans-serif' }}>
              {isSignupMode ? "Create account" : <>Welcome <span className="text-primary" style={{ fontFamily: '"Instrument Serif", Georgia, serif', fontStyle: "italic" }}>back</span></>}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">{isSignupMode ? "Please enter your details to create an account." : "Sign in to continue your research."}</p>

            <form onSubmit={handleAuth} className="mt-8 space-y-5">
              {isSignupMode && (
                <div className="space-y-2">
                  <Label htmlFor="name">Name</Label>
                  <Input id="name" type="text" placeholder="Enter your full name" value={name} onChange={e => setName(e.target.value)} required={isSignupMode} />
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="email">Email address</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} required className="h-11 pl-10" />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  {!isSignupMode && <button type="button" className="text-xs text-primary hover:underline" onClick={() => setIsResetDialogOpen(true)}>Forgot password?</button>}
                </div>
                <div className="relative">
                  <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input id="password" type={showPassword ? "text" : "password"} autoComplete={isSignupMode ? "new-password" : "current-password"} placeholder={isSignupMode ? "Create a password" : "Enter your password"} value={password} onChange={e => setPassword(e.target.value)} required className="h-11 pl-10 pr-10" />
                  <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(value => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {!isSignupMode && (
                <div className="flex items-center gap-2 pt-0.5">
                  <Checkbox id="remember" checked={rememberMe} onCheckedChange={checked => setRememberMe(checked as boolean)} />
                  <label htmlFor="remember" className="cursor-pointer text-sm text-muted-foreground">Keep me signed in for 30 days</label>
                </div>
              )}

              <Button type="submit" className="h-11 w-full gap-2" disabled={loading || authLoading}>
                {loading ? (isSignupMode ? "Creating account..." : "Signing in...") : (isSignupMode ? "Create account" : "Sign in")}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </Button>
            </form>

            {!isSignupMode && (
              <div className="mt-6 text-center text-sm text-muted-foreground">
                New to Mackinac Research? {" "}
                <Dialog open={isRequestDialogOpen} onOpenChange={setIsRequestDialogOpen}>
                  <DialogTrigger asChild><button type="button" className="font-medium text-primary hover:underline">Request access</button></DialogTrigger>
                  <DialogContent className="sm:max-w-md">
                    <DialogHeader><DialogTitle>Request Access</DialogTitle></DialogHeader>
                    <p className="mb-4 text-sm text-muted-foreground">Access to our regulatory database is currently limited to ensure data quality and security. Please provide your information below and we'll review your request promptly.</p>
                    <form onSubmit={handleRequestAccess} className="space-y-4">
                      <div className="space-y-2"><Label htmlFor="request-name">Name</Label><Input id="request-name" type="text" placeholder="Enter your full name" value={requestName} onChange={e => setRequestName(e.target.value)} required /></div>
                      <div className="space-y-2"><Label htmlFor="request-email">Email</Label><Input id="request-email" type="email" placeholder="Enter your email" value={requestEmail} onChange={e => setRequestEmail(e.target.value)} required /></div>
                      <div className="space-y-2"><Label htmlFor="request-reason">Reason for Request</Label><Textarea id="request-reason" placeholder="Please explain why you need access" value={requestReason} onChange={e => setRequestReason(e.target.value)} required className="min-h-[100px]" /></div>
                      <Button type="submit" className="w-full">Submit Request</Button>
                    </form>
                  </DialogContent>
                </Dialog>
              </div>
            )}
          </div>
        </main>

        <footer className="flex flex-col gap-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>© 2026 Mackinac Center for Public Policy</span>
          <nav aria-label="Footer" className="flex gap-4"><span>Privacy</span><span>Terms</span><span>Help</span></nav>
        </footer>
      </section>

      <aside className="relative hidden min-w-0 flex-1 py-3.5 pr-3.5 lg:flex">
        <div className="relative flex h-full w-full flex-col justify-end overflow-hidden rounded-[22px] bg-[#17211d] bg-cover bg-center" style={{ backgroundImage: "url('/lovable-uploads/04e7d99e-a53b-455d-9775-4f174826582d.png')" }}>
          <div className="absolute inset-0 bg-gradient-to-t from-[#101b17]/95 via-[#101b17]/40 to-[#101b17]/10" />
          <div className="relative z-10 px-8 pb-8 pt-20 xl:px-12 xl:pb-12">
            <h2 className="max-w-xl text-4xl font-medium leading-tight tracking-tight text-white xl:text-5xl" style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}>Michigan law,<br /><span className="italic text-[#9bc6a9]">made clear.</span></h2>
            <p className="mt-4 max-w-lg text-sm leading-6 text-white/75">The authoritative source for Michigan rules and regulations. Search statutes, track changes, and get answers grounded in the law.</p>
            <div className="mt-7 grid gap-2.5 xl:grid-cols-3">
              <div className="flex items-start gap-3 rounded-xl border border-white/15 bg-white/10 p-3.5 text-white backdrop-blur-sm"><Bell className="mt-0.5 h-4 w-4 shrink-0 text-[#a7d5b4]" /><span className="text-xs leading-5">Real-time rule change alerts</span></div>
              <div className="flex items-start gap-3 rounded-xl border border-white/15 bg-white/10 p-3.5 text-white backdrop-blur-sm"><Search className="mt-0.5 h-4 w-4 shrink-0 text-[#a7d5b4]" /><span className="text-xs leading-5">Search every statute and rule</span></div>
              <div className="flex items-start gap-3 rounded-xl border border-white/15 bg-white/10 p-3.5 text-white backdrop-blur-sm"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#a7d5b4]" /><span className="text-xs leading-5">AI answers with cited sources</span></div>
            </div>
          </div>
        </div>
      </aside>

      <Dialog open={isResetDialogOpen} onOpenChange={handleResetDialogClose}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Reset Password</DialogTitle></DialogHeader>
          <p className="mb-4 text-sm text-muted-foreground">Enter your email address and we'll send you a verification code.</p>
          <form onSubmit={handleSendResetCode} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="reset-email">Email</Label><Input id="reset-email" type="email" autoComplete="email" placeholder="Enter your email" value={resetEmail} onChange={e => setResetEmail(e.target.value)} required disabled={loading} /></div>
            <Button type="submit" className="w-full" disabled={loading}>{loading ? "Sending..." : "Send Code"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

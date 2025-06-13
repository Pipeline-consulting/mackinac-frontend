
import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Checkbox } from "../components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Textarea } from "../components/ui/textarea";
import { Label } from "../components/ui/label";
import { toast } from "sonner";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [requestName, setRequestName] = useState("");
  const [requestEmail, setRequestEmail] = useState("");
  const [requestReason, setRequestReason] = useState("");
  const [isRequestDialogOpen, setIsRequestDialogOpen] = useState(false);
  
  const {
    login
  } = useAuth();
  const [loading, setLoading] = useState(false);
  
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
    } catch (error) {
      toast.error("Invalid credentials. Please try again.");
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
  
  return (
    <div className="flex min-h-screen">
      <div className="w-2/5 flex flex-col justify-start bg-zinc-800 relative">
        {/* Hero image at the top - full width with straight corners */}
        <div className="w-full h-[380px] overflow-hidden">
          <img 
            src="/lovable-uploads/04e7d99e-a53b-455d-9775-4f174826582d.png" 
            alt="Mackinac Center Building" 
            className="w-full h-full object-cover"
          />
        </div>
        
        {/* Content section with padding */}
        <div className="px-10 py-6 flex flex-col h-full">
          <div className="text-white mb-10">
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
          
          <div className="mt-auto">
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
      
      <div className="w-3/5 flex items-center justify-center p-12">
        <div className="w-full max-w-md">
          {/* Centered logo above the form */}
          <div className="flex justify-center mb-8">
            <img 
              src="/lovable-uploads/4bc7db67-7f81-486a-8779-9a27b17b3d57.png" 
              alt="Mackinac Center Logo" 
              className="h-16 w-auto"
            />
          </div>
          
          <h2 className="text-2xl font-bold mb-2">Welcome back</h2>
          <p className="text-gray-600 mb-8">Please enter your details to sign in</p>
          
          <form onSubmit={handleLogin}>
            <div className="space-y-6">
              <div className="space-y-2">
                <label htmlFor="email" className="block text-sm font-medium">Email</label>
                <Input id="email" type="email" placeholder="Enter your email" value={email} onChange={e => setEmail(e.target.value)} required />
              </div>
              
              <div className="space-y-2">
                <label htmlFor="password" className="block text-sm font-medium">Password</label>
                <Input id="password" type="password" placeholder="Enter your password" value={password} onChange={e => setPassword(e.target.value)} required />
              </div>
              
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Checkbox id="remember" checked={rememberMe} onCheckedChange={checked => setRememberMe(checked as boolean)} />
                  <label htmlFor="remember" className="text-sm">Remember me</label>
                </div>
                
                <a href="#" className="text-sm text-primary hover:underline">Forgot password?</a>
              </div>
              
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Signing in..." : "Sign in"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

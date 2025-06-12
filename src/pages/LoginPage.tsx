
import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Checkbox } from "../components/ui/checkbox";
import { toast } from "sonner";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const { login } = useAuth();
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

  return (
    <div className="flex min-h-screen">
      {/* Left Side - Brand Section */}
      <div className="w-2/5 flex flex-col justify-center px-12 py-16 gradient-bg relative overflow-hidden">
        {/* Background decoration */}
        <div className="absolute inset-0 bg-gradient-to-br from-calypso-600/20 to-calypso-800/20"></div>
        <div className="absolute top-1/4 -left-10 w-32 h-32 bg-calypso-400/20 rounded-full blur-xl"></div>
        <div className="absolute bottom-1/4 -right-10 w-40 h-40 bg-calypso-300/20 rounded-full blur-xl"></div>
        
        <div className="relative z-10">
          <div className="mb-8 flex items-center">
            <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center mr-3 backdrop-blur-sm">
              <div className="w-6 h-6 bg-white rounded-sm"></div>
            </div>
            <h1 className="text-3xl font-bold text-white">Mackinac Center</h1>
          </div>
          
          <div className="text-white mb-12">
            <h2 className="text-xl font-semibold mb-4">Michigan Regulatory Intelligence</h2>
            <p className="text-calypso-100 mb-8 leading-relaxed">
              Access Michigan's comprehensive regulatory database and stay updated with the latest policy changes affecting your business.
            </p>
            
            <div className="space-y-4">
              <div className="flex items-center">
                <div className="w-5 h-5 bg-calypso-400 rounded-full flex items-center justify-center mr-3 flex-shrink-0">
                  <svg className="w-3 h-3 text-calypso-950" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                </div>
                <span className="text-calypso-50">Real-time regulatory updates</span>
              </div>
              
              <div className="flex items-center">
                <div className="w-5 h-5 bg-calypso-400 rounded-full flex items-center justify-center mr-3 flex-shrink-0">
                  <svg className="w-3 h-3 text-calypso-950" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                </div>
                <span className="text-calypso-50">Advanced search & filtering</span>
              </div>
              
              <div className="flex items-center">
                <div className="w-5 h-5 bg-calypso-400 rounded-full flex items-center justify-center mr-3 flex-shrink-0">
                  <svg className="w-3 h-3 text-calypso-950" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                </div>
                <span className="text-calypso-50">AI-powered compliance insights</span>
              </div>
            </div>
          </div>
          
          <div className="mt-auto">
            <Button variant="outline" className="w-full bg-white/10 text-white border-white/30 hover:bg-white/20 backdrop-blur-sm transition-smooth">
              Request Access
            </Button>
          </div>
        </div>
      </div>
      
      {/* Right Side - Login Form */}
      <div className="w-3/5 flex items-center justify-center p-12 bg-gradient-to-br from-mine-shaft-50 to-white">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <h2 className="text-3xl font-bold text-mine-shaft-900 mb-3">Welcome back</h2>
            <p className="text-mine-shaft-600">Please enter your details to sign in to your account</p>
          </div>
          
          <form onSubmit={handleLogin} className="space-y-6">
            <div className="space-y-2">
              <label htmlFor="email" className="block text-sm font-semibold text-mine-shaft-700">
                Email Address
              </label>
              <Input 
                id="email" 
                type="email" 
                placeholder="Enter your email" 
                value={email} 
                onChange={(e) => setEmail(e.target.value)} 
                required 
                className="h-12 border-mine-shaft-200 focus:border-calypso-500 focus:ring-calypso-500/20 transition-smooth"
              />
            </div>
            
            <div className="space-y-2">
              <label htmlFor="password" className="block text-sm font-semibold text-mine-shaft-700">
                Password
              </label>
              <Input 
                id="password" 
                type="password" 
                placeholder="Enter your password" 
                value={password} 
                onChange={(e) => setPassword(e.target.value)} 
                required 
                className="h-12 border-mine-shaft-200 focus:border-calypso-500 focus:ring-calypso-500/20 transition-smooth"
              />
            </div>
            
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <Checkbox 
                  id="remember" 
                  checked={rememberMe} 
                  onCheckedChange={(checked) => setRememberMe(checked as boolean)}
                  className="border-mine-shaft-300 data-[state=checked]:bg-calypso-600 data-[state=checked]:border-calypso-600"
                />
                <label htmlFor="remember" className="text-sm font-medium text-mine-shaft-700">
                  Remember me
                </label>
              </div>
              
              <a href="#" className="text-sm font-semibold text-calypso-600 hover:text-calypso-700 transition-smooth">
                Forgot password?
              </a>
            </div>
            
            <Button 
              type="submit" 
              className="w-full h-12 gradient-bg hover:shadow-glow transition-smooth font-semibold" 
              disabled={loading}
            >
              {loading ? (
                <div className="flex items-center space-x-2">
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                  <span>Signing in...</span>
                </div>
              ) : (
                "Sign in"
              )}
            </Button>
          </form>
          
          <div className="mt-8 pt-6 border-t border-mine-shaft-200">
            <p className="text-center text-sm text-mine-shaft-600">
              Don't have an account?{" "}
              <a href="#" className="font-semibold text-calypso-600 hover:text-calypso-700 transition-smooth">
                Contact administrator
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

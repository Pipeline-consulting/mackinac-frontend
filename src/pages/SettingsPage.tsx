
import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "../components/ui/avatar";
import { toast } from "sonner";

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  
  const handlePasswordChange = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (newPassword !== confirmNewPassword) {
      toast.error("New passwords don't match");
      return;
    }
    
    // In a real app, send to API
    toast.success("Password changed successfully");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmNewPassword("");
  };
  
  const handleEnableTwoFactor = () => {
    // In a real app, this would trigger 2FA setup
    toast.success("Two-factor authentication enabled");
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6">Settings</h1>
      
      <Tabs defaultValue="account" className="max-w-3xl">
        <TabsList>
          <TabsTrigger value="account">Account</TabsTrigger>
          <TabsTrigger value="members">Members</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
        </TabsList>
        
        <TabsContent value="account" className="mt-6">
          <div className="space-y-8">
            <div>
              <h2 className="text-xl font-medium mb-4">Profile</h2>
              
              <div className="flex items-center gap-4 mb-6">
                <Avatar className="h-20 w-20">
                  <AvatarImage src="/lovable-uploads/67e2eaad-aeb7-49a1-b447-754cab136a19.png" />
                  <AvatarFallback>JD</AvatarFallback>
                </Avatar>
                <Button variant="outline">Change Photo</Button>
              </div>
              
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Full Name</label>
                  <Input defaultValue={user?.name || "John Doe"} />
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Email</label>
                  <Input defaultValue={user?.email || "john.doe@example.com"} />
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Role</label>
                  <Input defaultValue={user?.role || "Administrator"} readOnly className="bg-muted/30" />
                </div>
              </div>
            </div>
            
            <div>
              <h2 className="text-xl font-medium mb-4">Password</h2>
              
              <form onSubmit={handlePasswordChange} className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Current Password</label>
                  <Input 
                    type="password" 
                    value={currentPassword}
                    onChange={e => setCurrentPassword(e.target.value)}
                    required
                  />
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">New Password</label>
                  <Input 
                    type="password"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    required
                  />
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Confirm New Password</label>
                  <Input 
                    type="password"
                    value={confirmNewPassword}
                    onChange={e => setConfirmNewPassword(e.target.value)}
                    required
                  />
                </div>
                
                <Button type="submit">Save Changes</Button>
              </form>
            </div>
            
            <div>
              <h2 className="text-xl font-medium mb-4">Two-Factor Authentication</h2>
              
              <div className="mb-4">
                <p>Add an extra layer of security to your account by enabling two-factor authentication.</p>
              </div>
              
              <Button onClick={handleEnableTwoFactor}>Enable</Button>
            </div>
          </div>
        </TabsContent>
        
        <TabsContent value="members" className="mt-6">
          <h2 className="text-xl font-medium mb-4">Team Members</h2>
          <p className="text-muted-foreground">Manage team members and their access levels</p>
          
          {/* This would contain member management UI */}
          <div className="mt-6 text-center p-10 border rounded-lg">
            <p>Team member management coming soon</p>
          </div>
        </TabsContent>
        
        <TabsContent value="notifications" className="mt-6">
          <h2 className="text-xl font-medium mb-4">Notification Preferences</h2>
          <p className="text-muted-foreground">Configure how you receive notifications</p>
          
          {/* This would contain notification settings UI */}
          <div className="mt-6 text-center p-10 border rounded-lg">
            <p>Notification preferences coming soon</p>
          </div>
        </TabsContent>
      </Tabs>
      
      <div className="border-t pt-6 mt-10">
        <Button variant="destructive" onClick={logout}>Log Out</Button>
      </div>
    </div>
  );
}

import { useState, useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";
import { supabase } from "../lib/supabase";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "../components/ui/avatar";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { UserPlus, Mail, Trash2, BellRing, Clock, Plus, Copy } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "../components/ui/alert-dialog";
import { Textarea } from "../components/ui/textarea";
import { Switch } from "../components/ui/switch";
import { Label } from "../components/ui/label";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../components/ui/collapsible";

export default function SettingsPage() {
  const { user, updateUser } = useAuth();
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || "");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  
  // New state for the member invite form
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [newMemberRole, setNewMemberRole] = useState("Member");
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);

  // Team members from Supabase
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  
  // Load team members from database
  useEffect(() => {
    const loadTeamMembers = async () => {
      try {
        console.log('Loading team members from profiles table...');
        
        const { data: profiles, error } = await supabase
          .from('profiles')
          .select('id, name, email, role, created_at')
          .order('created_at', { ascending: false });

        if (error) {
          console.error('Profiles table error:', error);
          
          // If profiles table doesn't exist or has permission issues, show mock data
          if (error.code === 'PGRST116' || error.message.includes('relation') || error.message.includes('permission')) {
            console.log('Profiles table not accessible, using fallback data');
            const mockMembers = [
              { id: user?.id || "1", name: user?.name || "Current User", email: user?.email || "admin@example.com", role: user?.role || "Admin", status: "Active" }
            ];
            setTeamMembers(mockMembers);
            toast.error('Team members feature requires database setup. Contact administrator.');
          } else {
            toast.error('Failed to load team members');
          }
          return;
        }

        console.log('Loaded profiles:', profiles);

        const members = (profiles || []).map(profile => ({
          id: profile.id,
          name: profile.name || profile.email?.split('@')[0] || 'User',
          email: profile.email,
          role: profile.role || 'Member',
          status: 'Active', // All confirmed users are active
        }));

        setTeamMembers(members);
      } catch (error) {
        console.error('Error fetching team members:', error);
        
        // Fallback to showing current user only
        const fallbackMembers = [
          { id: user?.id || "1", name: user?.name || "Current User", email: user?.email || "user@example.com", role: user?.role || "Member", status: "Active" }
        ];
        setTeamMembers(fallbackMembers);
        toast.error('Failed to load team members - using fallback data');
      } finally {
        setLoadingMembers(false);
      }
    };

    loadTeamMembers();
  }, [user]);
  
  // States for notification system
  const [notifications, setNotifications] = useState([
    { 
      id: "1", 
      name: "Daily Rule Updates", 
      triggerType: "time", 
      triggerValue: "daily", 
      emailTemplate: "Daily summary of all rule changes in the last 24 hours.",
      active: true,
      recipients: "all-team-members"
    },
    { 
      id: "2", 
      name: "Critical Regulation Changes", 
      triggerType: "event", 
      triggerValue: "rule-update", 
      emailTemplate: "Immediate notification when a critical regulation is updated.",
      active: true,
      recipients: "admins-only"
    }
  ]);
  
  // States for the new notification form
  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState(false);
  const [newNotificationName, setNewNotificationName] = useState("");
  const [newNotificationTriggerType, setNewNotificationTriggerType] = useState("time");
  const [newNotificationTriggerValue, setNewNotificationTriggerValue] = useState("daily");
  const [newNotificationTemplate, setNewNotificationTemplate] = useState("");
  const [newNotificationRecipients, setNewNotificationRecipients] = useState("all-team-members");
  
  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error("Please upload an image file");
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be less than 5MB");
      return;
    }

    try {
      setUploadingAvatar(true);

      // Create unique file name with user folder structure for RLS policies
      const fileExt = file.name.split('.').pop();
      const fileName = `avatar-${Date.now()}.${fileExt}`;
      const filePath = `${user?.id}/${fileName}`;

      // Upload to Supabase Storage
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: true
        });

      if (uploadError) {
        console.error('Upload error:', uploadError);
        toast.error("Failed to upload avatar");
        return;
      }

      // Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      // Update user profile with avatar URL
      const { error: profileError } = await supabase
        .from('profiles')
        .upsert({
          id: user?.id,
          avatar_url: publicUrl,
          updated_at: new Date().toISOString()
        }, {
          onConflict: 'id'
        });

      if (profileError) {
        console.error('Profile update error:', profileError);
        // If profiles table doesn't exist, just update local state
        if (profileError.code === 'PGRST116' || profileError.message.includes('relation')) {
          console.log('Profiles table not accessible, updating local state only');
        } else {
          toast.error("Failed to update profile");
          return;
        }
      }

      // Update local state and AuthContext
      setAvatarUrl(publicUrl);
      updateUser({ avatar_url: publicUrl });
      toast.success("Avatar uploaded successfully");
    } catch (error) {
      console.error('Error uploading avatar:', error);
      toast.error("Failed to upload avatar");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    
    console.log('Password change form submitted'); // Debug log
    
    if (!newPassword || !confirmNewPassword) {
      toast.error("Please fill in both password fields");
      return;
    }
    
    if (newPassword !== confirmNewPassword) {
      toast.error("New passwords don't match");
      return;
    }

    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters long");
      return;
    }
    
    setUpdatingPassword(true);
    
    try {
      console.log('Attempting to update password...'); // Debug log
      
      // Set up listener for auth state change to detect successful password update
      let updateCompleted = false;
      const unsubscribe = supabase.auth.onAuthStateChange((event) => {
        if (event === 'USER_UPDATED') {
          console.log('Password update detected via auth state change'); // Debug log
          updateCompleted = true;
        }
      });
      
      // Make the update request (don't await it since it might not resolve)
      console.log('Making updateUser request...'); // Debug log
      supabase.auth.updateUser({
        password: newPassword
      }).catch((error) => {
        console.error('UpdateUser promise rejected:', error);
      });
      
      // Wait for either the auth state change or timeout
      const startTime = Date.now();
      while (!updateCompleted && (Date.now() - startTime) < 8000) {
        await new Promise(resolve => setTimeout(resolve, 100)); // Wait 100ms
      }
      
      // Clean up listener
      unsubscribe.data?.subscription?.unsubscribe();
      
      if (updateCompleted) {
        console.log('Password updated successfully'); // Debug log
        toast.success("Password changed successfully");
        setNewPassword("");
        setConfirmNewPassword("");
      } else {
        toast.error("Password update timed out. It may have succeeded - try logging out and back in.");
      }
    } catch (error) {
      console.error('Error changing password:', error);
      toast.error(`Failed to change password: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      // Create user with Supabase Auth - they'll need to confirm email
      const { data, error } = await supabase.auth.signUp({
        email: newMemberEmail,
        password: Math.random().toString(36).slice(-8), // Temporary password
        options: {
          data: {
            name: newMemberName,
            role: newMemberRole,
            invited_by: user?.id,
          }
        }
      });

      if (error) {
        if (error.message.includes('already registered')) {
          toast.error('User is already registered');
        } else {
          toast.error(`Failed to send invitation: ${error.message}`);
        }
        return;
      }

      // If successful, add to local state for UI
      const newMember = {
        id: data.user?.id || `${teamMembers.length + 1}`,
        name: newMemberName,
        email: newMemberEmail,
        role: newMemberRole,
        status: "Pending"
      };
      
      setTeamMembers([...teamMembers, newMember]);
      toast.success(`Invitation sent to ${newMemberEmail}. They will receive a confirmation email.`);
      
      // Reset form and close modal
      setNewMemberName("");
      setNewMemberEmail("");
      setNewMemberRole("Member");
      setIsInviteModalOpen(false);
    } catch (error) {
      console.error('Error sending invitation:', error);
      toast.error('Failed to send invitation');
    }
  };

  const handleCopyInviteLink = async () => {
    try {
      // Create user with Supabase Auth first
      const { data, error } = await supabase.auth.signUp({
        email: newMemberEmail,
        password: Math.random().toString(36).slice(-8),
        options: {
          data: {
            name: newMemberName,
            role: newMemberRole,
            invited_by: user?.id,
            invite_method: 'link'
          }
        }
      });

      if (error) {
        if (error.message.includes('already registered')) {
          toast.error('User is already registered');
        } else {
          toast.error(`Failed to create invitation: ${error.message}`);
        }
        return;
      }

      // Generate invite link with proper token
      const inviteToken = btoa(`${data.user?.id}:${newMemberRole}:${Date.now()}`);
      const inviteLink = `${window.location.origin}/login?invite=${inviteToken}&email=${encodeURIComponent(newMemberEmail)}`;
      
      await navigator.clipboard.writeText(inviteLink);
      toast.success("Invite link copied to clipboard! User will still need to confirm their email.");
      
      // Add member to pending list
      const newMember = {
        id: data.user?.id || `${teamMembers.length + 1}`,
        name: newMemberName,
        email: newMemberEmail,
        role: newMemberRole,
        status: "Pending"
      };
      
      setTeamMembers([...teamMembers, newMember]);
      
      // Reset form and close modal
      setNewMemberName("");
      setNewMemberEmail("");
      setNewMemberRole("Member");
      setIsInviteModalOpen(false);
    } catch (error) {
      console.error('Error creating invite link:', error);
      toast.error("Failed to copy invite link");
    }
  };

  const handleDeleteMember = async (id: string) => {
    if (id === user?.id) {
      toast.error("You cannot delete your own account");
      return;
    }

    try {
      // Try to delete from profiles table if it exists
      const { error } = await supabase
        .from('profiles')
        .delete()
        .eq('id', id);

      if (error) {
        console.error('Error deleting member:', error);
        // If profiles table doesn't exist or has permission issues, just remove from local state
        if (error.code === 'PGRST116' || error.message.includes('relation') || error.message.includes('permission')) {
          console.log('Profiles table not accessible, removing from local state only');
        } else {
          toast.error('Failed to remove team member from database');
          return;
        }
      }

      // Remove from local state regardless
      setTeamMembers(teamMembers.filter(member => member.id !== id));
      toast.success("Team member removed");
    } catch (error) {
      console.error('Error deleting member:', error);
      // Fallback: just remove from local state
      setTeamMembers(teamMembers.filter(member => member.id !== id));
      toast.success("Team member removed (local only)");
    }
  };
  
  const handleAddNotification = (e: React.FormEvent) => {
    e.preventDefault();
    
    const newNotification = {
      id: `${notifications.length + 1}`,
      name: newNotificationName,
      triggerType: newNotificationTriggerType,
      triggerValue: newNotificationTriggerValue,
      emailTemplate: newNotificationTemplate,
      active: true,
      recipients: newNotificationRecipients
    };
    
    setNotifications([...notifications, newNotification]);
    toast.success(`Notification "${newNotificationName}" created`);
    
    // Reset form and close modal
    setNewNotificationName("");
    setNewNotificationTriggerType("time");
    setNewNotificationTriggerValue("daily");
    setNewNotificationTemplate("");
    setNewNotificationRecipients("all-team-members");
    setIsNotificationModalOpen(false);
  };
  
  const handleToggleNotificationStatus = (id: string, newStatus: boolean) => {
    setNotifications(
      notifications.map(notification => 
        notification.id === id 
          ? { ...notification, active: newStatus } 
          : notification
      )
    );
    
    const notification = notifications.find(n => n.id === id);
    if (notification) {
      toast.success(`Notification "${notification.name}" ${newStatus ? 'enabled' : 'disabled'}`);
    }
  };
  
  const handleDeleteNotification = (id: string) => {
    const notification = notifications.find(n => n.id === id);
    setNotifications(notifications.filter(n => n.id !== id));
    
    if (notification) {
      toast.success(`Notification "${notification.name}" deleted`);
    }
  };
  
  const getTriggerTypeDisplay = (type: string, value: string) => {
    if (type === "time") {
      switch (value) {
        case "daily": return "Daily at 9:00 AM";
        case "weekly": return "Weekly on Monday at 9:00 AM";
        case "monthly": return "Monthly on the 1st at 9:00 AM";
        default: return value;
      }
    } else if (type === "event") {
      switch (value) {
        case "rule-update": return "When any rule is updated";
        case "critical-update": return "When critical rules are updated";
        default: return value;
      }
    }
    return `${type}: ${value}`;
  };
  
  const getRecipientDisplay = (recipients: string) => {
    switch (recipients) {
      case "all-team-members": return "All team members";
      case "admins-only": return "Administrators only";
      default: return recipients;
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6">Settings</h1>
      
      <Tabs defaultValue="account" className="w-full">
        <TabsList>
          <TabsTrigger value="account">Account</TabsTrigger>
          <TabsTrigger value="members">Members</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
        </TabsList>
        
        <TabsContent value="account" className="mt-6 space-y-6">
          {/* Profile Section */}
          <Card>
            <CardHeader>
              <CardTitle>Profile Information</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col md:flex-row gap-6">
                {/* Avatar on the left */}
                <div className="flex-shrink-0">
                  <Avatar className="h-24 w-24">
                    <AvatarImage src={avatarUrl || user?.avatar_url || "/lovable-uploads/9cb73aa3-380b-4f4a-bc04-3547b87729f2.png"} />
                    <AvatarFallback>{user?.name?.split(' ').map(n => n[0]).join('').toUpperCase() || 'U'}</AvatarFallback>
                  </Avatar>
                  <div className="mt-4">
                    <input
                      type="file"
                      id="avatar-upload"
                      className="hidden"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      disabled={uploadingAvatar}
                    />
                    <label htmlFor="avatar-upload">
                      <Button 
                        variant="outline" 
                        className="w-full cursor-pointer" 
                        asChild
                        disabled={uploadingAvatar}
                      >
                        <span>
                          {uploadingAvatar ? "Uploading..." : "Change Photo"}
                        </span>
                      </Button>
                    </label>
                  </div>
                </div>
                
                {/* Profile fields on the right */}
                <div className="flex-grow space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Full Name</label>
                    <Input readOnly defaultValue={user?.name || "Michael Van Beek"} />
                  </div>
                  
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Email</label>
                    <Input readOnly defaultValue={user?.email || "VanBeek@mackinac.org"} />
                  </div>
                  
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Role</label>
                    <Input defaultValue={user?.role || "Administrator"} readOnly className="bg-muted/30" />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
          
          {/* Password Section */}
          <Card>
            <CardHeader>
              <CardTitle>Change Password</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePasswordChange} className="space-y-4">
                <p className="text-sm text-muted-foreground mb-4">
                  Enter a new password for your account. Make sure it's at least 6 characters long.
                </p>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">New Password</label>
                  <Input 
                    type="password"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    required
                    minLength={6}
                  />
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Confirm New Password</label>
                  <Input 
                    type="password"
                    value={confirmNewPassword}
                    onChange={e => setConfirmNewPassword(e.target.value)}
                    placeholder="Confirm new password"
                    required
                    minLength={6}
                  />
                </div>
                
                <Button 
                  type="submit" 
                  disabled={!newPassword || !confirmNewPassword || updatingPassword}
                >
                  {updatingPassword ? "Updating..." : "Update Password"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="members" className="mt-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Team Members</CardTitle>
              <Dialog open={isInviteModalOpen} onOpenChange={setIsInviteModalOpen}>
                <DialogTrigger asChild>
                  <Button className="flex items-center gap-2">
                    <UserPlus size={16} />
                    Add New Member
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Invite Team Member</DialogTitle>
                    <DialogDescription>
                      Send an invitation to join your team. They'll receive an email with a link to accept.
                    </DialogDescription>
                  </DialogHeader>
                  
                  <form onSubmit={handleInviteMember} className="space-y-4 py-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Name</label>
                      <Input 
                        value={newMemberName}
                        onChange={e => setNewMemberName(e.target.value)}
                        placeholder="Enter full name"
                        required
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Email</label>
                      <Input 
                        type="email"
                        value={newMemberEmail}
                        onChange={e => setNewMemberEmail(e.target.value)}
                        placeholder="email@example.com"
                        required
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Role</label>
                      <Select value={newMemberRole} onValueChange={setNewMemberRole}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select role" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Admin">Admin</SelectItem>
                          <SelectItem value="Member">Member</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    
                    <DialogFooter className="gap-2">
                      <Button type="button" variant="outline" onClick={handleCopyInviteLink} className="gap-2">
                        <Copy size={16} />
                        Copy Link
                      </Button>
                      <Button type="submit" className="gap-2">
                        <Mail size={16} />
                        Send Email
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="w-24">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingMembers ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-4">
                          <div className="flex justify-center items-center gap-2">
                            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary"></div>
                            Loading team members...
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : teamMembers.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-4 text-muted-foreground">
                          No team members found
                        </TableCell>
                      </TableRow>
                    ) : (
                      teamMembers.map((member) => (
                      <TableRow key={member.id}>
                        <TableCell className="font-medium">{member.name}</TableCell>
                        <TableCell>{member.email}</TableCell>
                        <TableCell>{member.role}</TableCell>
                        <TableCell>
                          <span className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ${
                            member.status === "Active" ? "bg-calypso-100 text-calypso-800" : "bg-yellow-100 text-yellow-800"
                          }`}>
                            {member.status}
                          </span>
                        </TableCell>
                        <TableCell>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                                <span className="sr-only">Delete member</span>
                                <Trash2 className="h-4 w-4 text-red-500" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  This will remove {member.name} from your team. This action cannot be undone.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleDeleteMember(member.id)}>
                                  Delete
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </TableCell>
                      </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="notifications" className="mt-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Notification Preferences</CardTitle>
              <Dialog open={isNotificationModalOpen} onOpenChange={setIsNotificationModalOpen}>
                <DialogTrigger asChild>
                  <Button className="flex items-center gap-2">
                    <Plus size={16} />
                    Create Notification
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[525px]">
                  <DialogHeader>
                    <DialogTitle>Create Notification</DialogTitle>
                    <DialogDescription>
                      Set up automated notifications that will be sent based on triggers you define.
                    </DialogDescription>
                  </DialogHeader>
                  
                  <form onSubmit={handleAddNotification} className="space-y-4 py-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Notification Name</label>
                      <Input 
                        value={newNotificationName}
                        onChange={e => setNewNotificationName(e.target.value)}
                        placeholder="E.g., Daily Updates, Critical Changes"
                        required
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Trigger Type</label>
                      <Select value={newNotificationTriggerType} onValueChange={setNewNotificationTriggerType}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select trigger type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="time">Time-based</SelectItem>
                          <SelectItem value="event">Event-based</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    
                    <div className="space-y-2">
                      <label className="text-sm font-medium">
                        {newNotificationTriggerType === "time" ? "Schedule" : "Event Type"}
                      </label>
                      <Select 
                        value={newNotificationTriggerValue} 
                        onValueChange={setNewNotificationTriggerValue}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select value" />
                        </SelectTrigger>
                        <SelectContent>
                          {newNotificationTriggerType === "time" ? (
                            <>
                              <SelectItem value="daily">Daily at 9:00 AM</SelectItem>
                              <SelectItem value="weekly">Weekly on Monday at 9:00 AM</SelectItem>
                              <SelectItem value="monthly">Monthly on the 1st at 9:00 AM</SelectItem>
                            </>
                          ) : (
                            <>
                              <SelectItem value="rule-update">When any rule is updated</SelectItem>
                              <SelectItem value="critical-update">When critical rules are updated</SelectItem>
                            </>
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                    
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Recipients</label>
                      <Select 
                        value={newNotificationRecipients}
                        onValueChange={setNewNotificationRecipients}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Who should receive this notification?" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all-team-members">All team members</SelectItem>
                          <SelectItem value="admins-only">Administrators only</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Email Template</label>
                      <Textarea 
                        value={newNotificationTemplate}
                        onChange={e => setNewNotificationTemplate(e.target.value)}
                        placeholder="Enter the email message that will be sent."
                        rows={4}
                        required
                      />
                      <p className="text-xs text-muted-foreground">
                        You can use {"{variable}"} syntax for dynamic content like {"{rule_name}"} or {"{update_date}"}.
                      </p>
                    </div>
                    
                    <DialogFooter>
                      <Button type="submit" className="gap-2">
                        <BellRing size={16} />
                        Create Notification
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              {notifications.length === 0 ? (
                <div className="text-center p-10 border rounded-lg">
                  <p className="text-muted-foreground">No notifications configured yet.</p>
                  <Button 
                    onClick={() => setIsNotificationModalOpen(true)} 
                    variant="outline" 
                    className="mt-4"
                  >
                    <Plus size={16} className="mr-2" /> Create your first notification
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  {notifications.map((notification) => (
                    <Card key={notification.id} className="border">
                      <CardContent className="pt-6">
                        <div className="flex flex-col md:flex-row justify-between gap-4">
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              {notification.triggerType === "time" ? (
                                <Clock size={18} className="text-calypso-500" />
                              ) : (
                                <BellRing size={18} className="text-amber-500" />
                              )}
                              <h3 className="font-medium text-lg">{notification.name}</h3>
                              <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-medium ${
                                notification.active ? 
                                "bg-calypso-100 text-calypso-800" : 
                                "bg-mine-shaft-100 text-mine-shaft-800"
                              }`}>
                                {notification.active ? "Active" : "Disabled"}
                              </span>
                            </div>
                            
                            <Collapsible className="w-full">
                              <div className="flex flex-col sm:flex-row sm:gap-8 text-sm text-muted-foreground mb-2">
                                <div>
                                  <span className="font-medium">Trigger:</span>{" "}
                                  {getTriggerTypeDisplay(notification.triggerType, notification.triggerValue)}
                                </div>
                                <div>
                                  <span className="font-medium">Recipients:</span>{" "}
                                  {getRecipientDisplay(notification.recipients)}
                                </div>
                              </div>
                              
                              <CollapsibleTrigger asChild>
                                <Button variant="ghost" size="sm" className="p-0 h-auto text-xs">
                                  View template
                                </Button>
                              </CollapsibleTrigger>
                              <CollapsibleContent className="mt-2">
                                <div className="rounded-md bg-muted/50 p-3 text-sm">
                                  {notification.emailTemplate}
                                </div>
                              </CollapsibleContent>
                            </Collapsible>
                          </div>
                          
                          <div className="flex items-center gap-2">
                            <div className="flex items-center space-x-2">
                              <Switch 
                                id={`notification-${notification.id}`}
                                checked={notification.active}
                                onCheckedChange={(checked) => handleToggleNotificationStatus(notification.id, checked)}
                              />
                              <Label htmlFor={`notification-${notification.id}`}>
                                {notification.active ? "Enabled" : "Disabled"}
                              </Label>
                            </div>
                            
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="icon" className="text-red-500">
                                  <Trash2 size={16} />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Delete Notification</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    Are you sure you want to delete the "{notification.name}" notification? 
                                    This action cannot be undone.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction 
                                    onClick={() => handleDeleteNotification(notification.id)}
                                    className="bg-red-600 hover:bg-red-700"
                                  >
                                    Delete
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

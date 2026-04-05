import { useState, useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";
import { supabase } from "../lib/supabase";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { PageHeader } from "../components/PageHeader";
import { Avatar, AvatarFallback, AvatarImage } from "../components/ui/avatar";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { UserPlus, Mail, Trash2, Copy, ShieldCheck, User as UserIcon, RefreshCw } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "../components/ui/alert-dialog";
import { Badge } from "../components/ui/badge";
import { EmailTemplatePreview } from "../components/EmailTemplatePreview";

interface TeamMember {
  id: string;
  name: string;
  email: string;
  roles: string[];
  isAdmin: boolean;
  status: 'Active' | 'Pending';
  setupCompleted: boolean;
}

export default function SettingsPage() {
  const { user, updateUser } = useAuth();
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || "");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [fullName, setFullName] = useState(user?.name || "");
  const [updatingProfile, setUpdatingProfile] = useState(false);
  
  // Hidden users that should not appear in the members list
  const hiddenUserEmails = [
    "ali@codeforpakistan.org",
    "dejavu87@gmail.com", 
    "dbirmler@gmail.com",
    "hassan@boostpanda.ai",
    "ali@boostpanda.ai"
  ];
  
  // New state for the member invite form
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [newMemberRole, setNewMemberRole] = useState("user");
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);

  // Team members from Supabase
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [updatingRole, setUpdatingRole] = useState<string | null>(null);
  const [sendingReminder, setSendingReminder] = useState<string | null>(null);
  
  // Check if current user is admin
  const isCurrentUserAdmin = user?.roles?.includes('admin') || false;

  // Load team members from database
  useEffect(() => {
    loadTeamMembers();
  }, [user]);

  const loadTeamMembers = async () => {
    try {
      console.log('Loading team members with roles...');
      setLoadingMembers(true);
      
      // Fetch profiles including setup_completed field
      const { data: profiles, error: profileError } = await supabase
        .from('profiles')
        .select('id, name, email, created_at, setup_completed')
        .order('created_at', { ascending: false });

      if (profileError) {
        console.error('Error loading profiles:', profileError);
        toast.error('Failed to load team members');
        return;
      }

      // Fetch all user roles
      const { data: userRoles, error: rolesError } = await supabase
        .from('user_roles')
        .select('user_id, role');

      if (rolesError) {
        console.error('Error loading roles:', rolesError);
        toast.error('Failed to load user roles');
        return;
      }

      // Combine profiles with their roles
      const members: TeamMember[] = (profiles || []).map(profile => {
        const roles = userRoles?.filter(r => r.user_id === profile.id).map(r => r.role) || [];
        const setupCompleted = profile.setup_completed ?? true; // Default to true for existing users
        return {
          id: profile.id,
          name: profile.name || profile.email?.split('@')[0] || 'User',
          email: profile.email,
          roles: roles,
          isAdmin: roles.includes('admin'),
          status: setupCompleted ? 'Active' : 'Pending',
          setupCompleted: setupCompleted,
        };
      });

      console.log('Loaded team members:', members);
      setTeamMembers(members);
    } catch (error) {
      console.error('Error loading team members:', error);
      toast.error('Failed to load team members');
    } finally {
      setLoadingMembers(false);
    }
  };
  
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
        .update({
          avatar_url: publicUrl,
          updated_at: new Date().toISOString()
        })
        .eq('id', user?.id);

      if (profileError) {
        console.error('Profile update error:', profileError);
        toast.error("Failed to update profile");
        return;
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

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!fullName.trim()) {
      toast.error("Name cannot be empty");
      return;
    }
    
    setUpdatingProfile(true);
    
    try {
      // Update profile in database
      const { error } = await supabase
        .from('profiles')
        .update({ name: fullName.trim() })
        .eq('id', user?.id);

      if (error) {
        console.error('Profile update error:', error);
        toast.error(`Failed to update profile: ${error.message}`);
        return;
      }

      // Update local context
      updateUser({ name: fullName.trim() });
      toast.success("Profile updated successfully");
    } catch (error) {
      console.error('Error updating profile:', error);
      toast.error("Failed to update profile");
    } finally {
      setUpdatingProfile(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    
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
      const { error } = await supabase.auth.updateUser({
        password: newPassword
      });

      if (error) throw error;

      toast.success("Password changed successfully");
      setNewPassword("");
      setConfirmNewPassword("");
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
      console.log('Creating user with role:', newMemberRole);
      
      // Use admin API to create user without triggering Supabase's default email
      const { error: createError } = await supabase.functions.invoke('manage-user-roles', {
        body: {
          action: 'create',
          email: newMemberEmail,
          name: newMemberName,
          role: newMemberRole
        }
      });

      if (createError) {
        if (createError.message?.includes('already registered')) {
          toast.error('User is already registered');
        } else {
          toast.error(`Failed to send invitation: ${createError.message}`);
        }
        return;
      }

      toast.success(`Invitation sent to ${newMemberEmail}. They will receive a branded email.`);
      
      // Reset form and close modal
      setNewMemberName("");
      setNewMemberEmail("");
      setNewMemberRole("user");
      setIsInviteModalOpen(false);
      
      // Reload members
      loadTeamMembers();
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

      if (!data.user) {
        toast.error('Failed to create user');
        return;
      }

      // Assign role if admin
      if (newMemberRole === 'admin') {
        await supabase.functions.invoke('manage-user-roles', {
          body: {
            action: 'assign',
            target_user_id: data.user.id,
            role: 'admin'
          }
        });
      }

      // Generate invite link
      const inviteToken = btoa(`${data.user.id}:${newMemberRole}:${Date.now()}`);
      const inviteLink = `${window.location.origin}/login?invite=${inviteToken}&email=${encodeURIComponent(newMemberEmail)}`;
      
      await navigator.clipboard.writeText(inviteLink);
      toast.success("Invite link copied to clipboard!");
      
      // Reset form and close modal
      setNewMemberName("");
      setNewMemberEmail("");
      setNewMemberRole("user");
      setIsInviteModalOpen(false);
      
      // Reload members
      loadTeamMembers();
    } catch (error) {
      console.error('Error creating invite link:', error);
      toast.error("Failed to copy invite link");
    }
  };

  const handleRoleChange = async (userId: string, currentRoles: string[], newRole: 'admin' | 'user') => {
    if (userId === user?.id) {
      toast.error("You cannot change your own role");
      return;
    }

    setUpdatingRole(userId);
    
    try {
      console.log(`Changing role for user ${userId} to ${newRole}`);
      
      // If switching to admin, assign admin role
      if (newRole === 'admin' && !currentRoles.includes('admin')) {
        const { error } = await supabase.functions.invoke('manage-user-roles', {
          body: {
            action: 'assign',
            target_user_id: userId,
            role: 'admin'
          }
        });

        if (error) throw error;
        toast.success('Admin role assigned successfully');
      }
      
      // If switching to user, revoke admin role
      if (newRole === 'user' && currentRoles.includes('admin')) {
        const { error } = await supabase.functions.invoke('manage-user-roles', {
          body: {
            action: 'revoke',
            target_user_id: userId,
            role: 'admin'
          }
        });

        if (error) throw error;
        toast.success('Admin role revoked successfully');
      }
      
      // Reload members to show updated roles
      await loadTeamMembers();
    } catch (error) {
      console.error('Error changing role:', error);
      toast.error('Failed to update role');
    } finally {
      setUpdatingRole(null);
    }
  };

  const handleDeleteMember = async (id: string) => {
    if (id === user?.id) {
      toast.error("You cannot delete your own account");
      return;
    }

    try {
      // Use edge function to delete user from auth (requires service role)
      const { error } = await supabase.functions.invoke('manage-user-roles', {
        body: {
          action: 'delete',
          target_user_id: id
        }
      });

      if (error) {
        console.error('Error deleting member:', error);
        toast.error(`Failed to remove team member: ${error.message}`);
        return;
      }

      toast.success("Team member removed successfully");
      loadTeamMembers();
    } catch (error) {
      console.error('Error deleting member:', error);
      toast.error("Failed to remove team member");
    }
  };

  const handleSendReminder = async (member: TeamMember) => {
    setSendingReminder(member.id);
    
    try {
      // Generate a new OTP for the user
      const { error: otpError } = await supabase.functions.invoke('send-otp', {
        body: {
          email: member.email,
          type: 'invite'
        }
      });

      if (otpError) {
        console.error('Error generating OTP:', otpError);
        toast.error(`Failed to send reminder: ${otpError.message}`);
        return;
      }

      // Build the invite link with email
      const inviteLink = `${window.location.origin}/verify-otp?email=${encodeURIComponent(member.email)}&type=invite`;

      // Send the reminder email
      const { error: emailError } = await supabase.functions.invoke('send-reminder-email', {
        body: {
          name: member.name,
          email: member.email,
          inviteLink: inviteLink
        }
      });

      if (emailError) {
        console.error('Error sending reminder email:', emailError);
        toast.error(`Failed to send reminder: ${emailError.message}`);
        return;
      }

      toast.success(`Reminder sent to ${member.email}`);
    } catch (error) {
      console.error('Error sending reminder:', error);
      toast.error('Failed to send reminder');
    } finally {
      setSendingReminder(null);
    }
  };
  
  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <PageHeader title="Settings" />
      
      <Tabs defaultValue="account" className="w-full">
        <TabsList>
          <TabsTrigger value="account">Account</TabsTrigger>
          {isCurrentUserAdmin && <TabsTrigger value="members">Members</TabsTrigger>}
          <TabsTrigger value="email-templates">Email Templates</TabsTrigger>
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
                  <form onSubmit={handleProfileUpdate} className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Full Name</label>
                      <Input 
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Enter your full name"
                        required
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Email</label>
                      <Input readOnly defaultValue={user?.email || ""} className="bg-muted/30" />
                    </div>
                    
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Role</label>
                      <div className="flex gap-2">
                        {user?.roles?.map(role => (
                          <Badge key={role} variant={role === 'admin' ? 'default' : 'secondary'}>
                            {role === 'admin' ? (
                              <><ShieldCheck className="h-3 w-3 mr-1" />Admin</>
                            ) : (
                              <><UserIcon className="h-3 w-3 mr-1" />User</>
                            )}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    
                    <Button 
                      type="submit" 
                      disabled={!fullName.trim() || fullName.trim() === user?.name || updatingProfile}
                    >
                      {updatingProfile ? "Updating..." : "Update Profile"}
                    </Button>
                  </form>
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
        
        {isCurrentUserAdmin && (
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
                            <SelectItem value="admin">Admin (can manage AI agents, view feedback, and add members)</SelectItem>
                            <SelectItem value="user">User (can use chat and library)</SelectItem>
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
                        teamMembers
                          .filter(member => !hiddenUserEmails.includes(member.email))
                          .map((member) => (
                        <TableRow key={member.id}>
                          <TableCell className="font-medium">{member.name}</TableCell>
                          <TableCell>{member.email}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              {isCurrentUserAdmin && member.id !== user?.id ? (
                                <Select 
                                  value={member.isAdmin ? 'admin' : 'user'} 
                                  onValueChange={(value) => handleRoleChange(member.id, member.roles, value as 'admin' | 'user')}
                                  disabled={updatingRole === member.id}
                                >
                                  <SelectTrigger className="w-[150px]">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="admin">
                                      <div className="flex items-center gap-2">
                                        <ShieldCheck className="h-3 w-3" />
                                        Admin
                                      </div>
                                    </SelectItem>
                                    <SelectItem value="user">
                                      <div className="flex items-center gap-2">
                                        <UserIcon className="h-3 w-3" />
                                        User
                                      </div>
                                    </SelectItem>
                                  </SelectContent>
                                </Select>
                              ) : (
                                <Badge variant={member.isAdmin ? 'default' : 'secondary'}>
                                  {member.isAdmin ? (
                                    <><ShieldCheck className="h-3 w-3 mr-1" />Admin</>
                                  ) : (
                                    <><UserIcon className="h-3 w-3 mr-1" />User</>
                                  )}
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                             <span className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ${
                               member.status === "Active" ? "bg-shakespeare-100 text-shakespeare-800" : "bg-yellow-100 text-yellow-800"
                             }`}>
                              {member.status}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              {/* Send Reminder button - only for Pending users */}
                              {member.status === 'Pending' && member.id !== user?.id && (
                                <Button 
                                  variant="ghost" 
                                  size="sm" 
                                  className="h-8 w-8 p-0"
                                  onClick={() => handleSendReminder(member)}
                                  disabled={sendingReminder === member.id}
                                  title="Send reminder email"
                                >
                                  <span className="sr-only">Send reminder</span>
                                  {sendingReminder === member.id ? (
                                    <RefreshCw className="h-4 w-4 animate-spin text-muted-foreground" />
                                  ) : (
                                    <Mail className="h-4 w-4 text-shakespeare-600" />
                                  )}
                                </Button>
                              )}
                              {/* Delete button */}
                              {member.id !== user?.id && (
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
                              )}
                            </div>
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
        )}

        <TabsContent value="email-templates" className="mt-6">
          <EmailTemplatePreview />
        </TabsContent>
      </Tabs>
    </div>
  );
}

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface RoleManagementRequest {
  action: 'assign' | 'revoke' | 'list' | 'delete' | 'create';
  target_user_id?: string;
  role?: 'admin' | 'user';
  email?: string;
  name?: string;
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { persistSession: false } }
    );

    // Get authenticated user
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      console.error('No authorization header provided');
      throw new Error('No authorization header');
    }

    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(
      authHeader.replace('Bearer ', '')
    );

    if (userError || !user) {
      console.error('User authentication failed:', userError);
      throw new Error('Unauthorized');
    }

    console.log('Authenticated user:', user.id);

    // Check if requesting user is admin
    const { data: roles, error: roleError } = await supabaseClient
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .eq('role', 'admin');

    if (roleError) {
      console.error('Error checking admin role:', roleError);
      throw new Error('Failed to verify permissions');
    }

    if (!roles || roles.length === 0) {
      console.error('User is not an admin:', user.id);
      throw new Error('Insufficient permissions');
    }

    console.log('User is admin, processing request');

    const body: RoleManagementRequest = await req.json();
    console.log('Request body:', body);

    // Handle different actions
    if (body.action === 'assign' && body.target_user_id && body.role) {
      console.log(`Assigning role ${body.role} to user ${body.target_user_id}`);
      
      const { error } = await supabaseClient
        .from('user_roles')
        .upsert({
          user_id: body.target_user_id,
          role: body.role,
          assigned_by: user.id,
        }, {
          onConflict: 'user_id,role'
        });

      if (error) {
        console.error('Error assigning role:', error);
        throw error;
      }

      console.log('Role assigned successfully');
      return new Response(
        JSON.stringify({ success: true, message: 'Role assigned' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (body.action === 'revoke' && body.target_user_id && body.role) {
      console.log(`Revoking role ${body.role} from user ${body.target_user_id}`);
      
      const { error } = await supabaseClient
        .from('user_roles')
        .delete()
        .eq('user_id', body.target_user_id)
        .eq('role', body.role);

      if (error) {
        console.error('Error revoking role:', error);
        throw error;
      }

      console.log('Role revoked successfully');
      return new Response(
        JSON.stringify({ success: true, message: 'Role revoked' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (body.action === 'list') {
      console.log('Listing all user roles');
      
      const { data, error } = await supabaseClient
        .from('user_roles')
        .select('user_id, role, assigned_at')
        .order('assigned_at', { ascending: false });

      if (error) {
        console.error('Error listing roles:', error);
        throw error;
      }

      console.log(`Found ${data?.length || 0} role entries`);
      return new Response(
        JSON.stringify({ roles: data }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (body.action === 'delete' && body.target_user_id) {
      console.log(`Deleting user ${body.target_user_id}`);
      
      // Prevent self-deletion
      if (body.target_user_id === user.id) {
        throw new Error('Cannot delete your own account');
      }

      // Delete user from auth (will cascade to profiles and user_roles)
      const { error } = await supabaseClient.auth.admin.deleteUser(
        body.target_user_id
      );

      if (error) {
        console.error('Error deleting user:', error);
        throw error;
      }

      console.log('User deleted successfully');
      return new Response(
        JSON.stringify({ success: true, message: 'User deleted' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (body.action === 'create' && body.email && body.name && body.role) {
      console.log(`Creating new user ${body.email} with role ${body.role}`);
      
      // Create user without sending Supabase's default email
      const { data: newUser, error: createError } = await supabaseClient.auth.admin.createUser({
        email: body.email,
        email_confirm: true, // Auto-confirm email
        user_metadata: {
          name: body.name
        }
      });

      if (createError) {
        console.error('Error creating user:', createError);
        throw createError;
      }

      console.log('User created:', newUser.user.id);

      // Create profile
      const { error: profileError } = await supabaseClient
        .from('profiles')
        .insert({
          id: newUser.user.id,
          name: body.name,
          email: body.email,
          role: 'user',
          avatar_url: '/default-avatar.jpg'
        });

      if (profileError) {
        console.error('Error creating profile:', profileError);
        // Don't throw - user is created, we can fix profile manually
      }

      // Assign role in user_roles table
      const { error: roleError } = await supabaseClient
        .from('user_roles')
        .insert({
          user_id: newUser.user.id,
          role: body.role,
          assigned_by: user.id
        });

      if (roleError) {
        console.error('Error assigning role:', roleError);
        // Don't throw - user is created, we can assign role manually
      }

      // Generate password reset link that redirects to setup-account page
      const { data: resetData, error: resetError } = await supabaseClient.auth.admin.generateLink({
        type: 'recovery',
        email: body.email,
        options: {
          redirectTo: `${Deno.env.get('SUPABASE_URL')?.includes('jcfjsvbdugtabrvrbvgk') ? 'https://research.mackinac.org' : 'http://localhost:5173'}/setup-account`
        }
      });

      if (resetError) {
        console.error('Error generating reset link:', resetError);
        throw resetError;
      }

      console.log('Generated reset link with redirect to setup-account');

      // Send branded invite email via Resend
      const inviteLink = resetData.properties.action_link;
      
      const resendResponse = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-invite-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${Deno.env.get('SUPABASE_ANON_KEY')}`
        },
        body: JSON.stringify({
          email: body.email,
          name: body.name,
          inviteLink: inviteLink
        })
      });

      if (!resendResponse.ok) {
        console.error('Error sending invite email');
        throw new Error('Failed to send invite email');
      }

      console.log('Invite email sent successfully');

      return new Response(
        JSON.stringify({ 
          success: true, 
          message: 'User created and invite sent',
          user_id: newUser.user.id
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    throw new Error('Invalid action');

  } catch (error: any) {
    console.error('Error in manage-user-roles function:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        status: error.message === 'Unauthorized' || error.message === 'Insufficient permissions' ? 403 : 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});

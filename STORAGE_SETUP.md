# Supabase Storage Setup for Avatars

## Steps to Enable Avatar Upload:

### 1. Create Storage Bucket
1. Go to your Supabase Dashboard
2. Navigate to Storage → Buckets
3. Click "New bucket"
4. Name it: `avatars`
5. Toggle "Public bucket" to ON (this allows avatars to be displayed publicly)
6. Click "Create bucket"

### 2. Set Up RLS Policies
After creating the bucket, set up these policies:

1. Click on the `avatars` bucket
2. Go to "Policies" tab
3. Add these policies:

**Policy 1: Users can upload own avatar**
- Name: `Users can upload own avatar`
- Action: INSERT
- Target roles: authenticated
- WITH CHECK expression: `auth.uid()::text = (storage.foldername(name))[1]`

**Policy 2: Users can update own avatar**
- Name: `Users can update own avatar`
- Action: UPDATE
- Target roles: authenticated
- USING expression: `auth.uid()::text = (storage.foldername(name))[1]`

**Policy 3: Public can view avatars**
- Name: `Avatars are publicly accessible`
- Action: SELECT
- Target roles: anon, authenticated
- USING expression: `true`

### 3. Update Database
Run the SQL script in `database-setup.sql` to:
- Add `avatar_url` column to profiles table
- Set up automatic profile creation with avatar support

## Features Implemented:

✅ **Password Change**
- Uses Supabase Auth `updateUser()`
- Minimum 6 characters validation
- Confirmation password matching
- No current password required (Supabase handles auth)

✅ **Avatar Upload**
- Drag & drop or click to upload
- Image validation (type and size)
- Stored in Supabase Storage
- URL saved to profiles table
- Displayed in Settings and Sidebar
- Automatic fallback to default avatar

## Testing:

1. **Password Change**: Go to Settings → Account → Change Password
2. **Avatar Upload**: Go to Settings → Account → Click "Change Photo"

## Troubleshooting:

- If avatar upload fails with "Failed to upload avatar", check:
  - Storage bucket exists and is public
  - RLS policies are correctly set
  - File is an image under 5MB

- If profile update fails, the avatar will still upload and display locally
- The app gracefully handles missing profiles table
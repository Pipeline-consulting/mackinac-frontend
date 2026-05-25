-- Update the handle_new_user function to set default avatar
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
BEGIN
  -- Insert profile with default avatar
  INSERT INTO public.profiles (id, name, email, role, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', NEW.email),
    NEW.email,
    'user',
    '/default-avatar.jpg'
  );
  
  -- Assign default 'user' role in user_roles table
  INSERT INTO public.user_roles (user_id, role, assigned_by)
  VALUES (NEW.id, 'user'::app_role, NEW.id);
  
  RETURN NEW;
END;
$function$;
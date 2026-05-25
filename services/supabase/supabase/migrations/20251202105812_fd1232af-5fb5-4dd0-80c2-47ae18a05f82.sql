-- Create OTP codes table for email verification
CREATE TABLE public.otp_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  code text NOT NULL,
  type text NOT NULL CHECK (type IN ('password_reset', 'invite', 'login')),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz DEFAULT now()
);

-- Create indexes for faster lookups
CREATE INDEX idx_otp_codes_email_type ON public.otp_codes(email, type);
CREATE INDEX idx_otp_codes_expires_at ON public.otp_codes(expires_at);

-- Enable RLS (service role only access - no public policies)
ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;

-- No public access policies - all access through edge functions with service role
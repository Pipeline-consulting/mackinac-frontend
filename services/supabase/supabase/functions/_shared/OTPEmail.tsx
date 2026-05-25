import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Text,
  Section,
} from "npm:@react-email/components@0.0.22";
import * as React from "npm:react@18.3.1";

interface OTPEmailProps {
  code: string;
  type: "password_reset" | "invite" | "login";
  email: string;
}

export const OTPEmail = ({ code, type, email }: OTPEmailProps) => {
  const title = type === "password_reset" 
    ? "Reset Your Password" 
    : type === "invite"
    ? "Welcome to Mackinac Center"
    : "Your Verification Code";

  const message = type === "password_reset"
    ? "You requested to reset your password. Use the code below to continue:"
    : type === "invite"
    ? "You've been invited to join Mackinac Center Research. Use the code below to get started:"
    : "Use the code below to verify your identity:";

  // Build URL with proper query parameters
  const instructionUrl = `https://research.mackinac.org/verify-otp?email=${encodeURIComponent(email)}&type=${type}`;

  return (
    <Html>
      <Head />
      <Preview>{title}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>{title}</Heading>
          <Text style={text}>{message}</Text>
          
          <Section style={codeContainer}>
            <Text style={codeText}>{code}</Text>
          </Section>

          <Text style={text}>
            This code will expire in <strong>15 minutes</strong>.
          </Text>

          {type === "invite" && (
            <>
              <Section style={buttonContainer}>
                <a href={instructionUrl} style={button}>
                  Set Up Your Account
                </a>
              </Section>
              <Text style={text}>
                Click the button above or visit <a href={instructionUrl} style={linkStyle}>research.mackinac.org/verify-otp</a> and enter this code to complete your account setup.
              </Text>
            </>
          )}
          
          <Text style={footerText}>
            If you didn't request this code, you can safely ignore this email.
          </Text>
          
          <Text style={footer}>
            Mackinac Center for Public Policy
          </Text>
        </Container>
      </Body>
    </Html>
  );
};

export default OTPEmail;

const main = {
  backgroundColor: "#f6f9fc",
  fontFamily:
    '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Ubuntu,sans-serif',
};

const container = {
  backgroundColor: "#ffffff",
  margin: "0 auto",
  padding: "20px 0 48px",
  marginBottom: "64px",
};

const h1 = {
  color: "#333",
  fontSize: "24px",
  fontWeight: "bold",
  margin: "40px 0",
  padding: "0",
  textAlign: "center" as const,
};

const text = {
  color: "#333",
  fontSize: "16px",
  lineHeight: "26px",
  textAlign: "center" as const,
  margin: "16px 0",
};

const codeContainer = {
  background: "#f4f4f4",
  borderRadius: "8px",
  margin: "32px auto",
  padding: "24px",
  textAlign: "center" as const,
  width: "fit-content",
};

const codeText = {
  color: "#000",
  fontSize: "42px",
  fontWeight: "bold",
  letterSpacing: "8px",
  lineHeight: "48px",
  margin: "0",
  fontFamily: "monospace",
};

const footerText = {
  color: "#8898aa",
  fontSize: "14px",
  lineHeight: "24px",
  textAlign: "center" as const,
  marginTop: "32px",
};

const footer = {
  color: "#8898aa",
  fontSize: "12px",
  lineHeight: "16px",
  textAlign: "center" as const,
  marginTop: "48px",
};

const buttonContainer = {
  textAlign: "center" as const,
  margin: "32px 0",
};

const button = {
  backgroundColor: "#0070f3",
  borderRadius: "8px",
  color: "#ffffff",
  fontSize: "16px",
  fontWeight: "bold",
  textDecoration: "none",
  textAlign: "center" as const,
  display: "inline-block",
  padding: "14px 32px",
};

const linkStyle = {
  color: "#0070f3",
  textDecoration: "underline",
};

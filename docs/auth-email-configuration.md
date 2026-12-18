# Tradibu authentication email configuration

The application now keeps local development redirects local, while deployed authentication links use the canonical Tradibu origin. Set this Vercel environment variable before deploying:

```text
VITE_PUBLIC_SITE_URL=https://www.tradibu.com
```

After deployment, configure Supabase Auth:

1. In **Authentication → URL Configuration**, set **Site URL** to `https://www.tradibu.com`.
2. Add these exact production redirect URLs:
   - `https://www.tradibu.com/auth/callback`
   - `https://www.tradibu.com/auth/reset-password`
3. Keep local redirect URLs only for development, for example:
   - `http://127.0.0.1:8080/auth/callback`
   - `http://127.0.0.1:8080/auth/reset-password`
4. In **Authentication → Email Templates**, use `{{ .ConfirmationURL }}` for both confirmation and recovery links. Do not paste a localhost URL into a template.
5. Request a fresh confirmation email after deployment. Existing emails can still contain the old redirect URL until they expire.

The sender address and the “powered by Supabase” footer are controlled by Supabase’s email provider. To send branded Tradibu email, configure a verified Tradibu sender with custom SMTP in Supabase Auth. SMTP credentials must remain in Supabase, never in `VITE_` variables or browser code.

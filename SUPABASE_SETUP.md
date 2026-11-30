# Supabase Online Multiplayer Setup Guide

> **Live setup:** tables live in the `tactica` schema of the shared `floww` project (ref `qwkosdxnppljktjxxpfl`); `tactica` is added to Data API exposed schemas. Deploy the function with `npx supabase functions deploy room-action --remote=qwkosdxnppljktjxxpfl --no-verify-jwt --use-api`.

TACTA already runs immediately out-of-the-box in **Local / Multi-Tab Mode** (via `localStorage` + `BroadcastChannel` + AI bots).
Follow these steps whenever you want to take your rooms live online with friends across the internet via Supabase.

## 1. Create a Supabase Project
1. Sign up or log in at [supabase.com](https://supabase.com) and create a free project.
2. In your Supabase Dashboard, open **Authentication -> Sign In / Providers** and enable **Allow anonymous sign-ins** (this lets friends join via a 6-character code or invite URL with just a nickname, no password required).

## 2. Link, Push Schema & Deploy the Edge Function
From the project root (`tacta-online/`), run:

```bash
# Authenticate CLI
supabase login

# Link to your cloud project (find your Project Ref in Project Settings -> General)
supabase link --project-ref YOUR_PROJECT_REF

# Push tables, strict RLS policies, get_my_hand RPC, and Realtime publication
supabase db push

# Deploy the authoritative game server Edge Function
supabase functions deploy room-action --no-verify-jwt
```

> **Note:** `--no-verify-jwt` allows browser CORS preflight checks cleanly while `room-action/index.ts` still validates every caller's Supabase JWT on every request via `supabase.auth.getUser()`.

## 3. Connect Your Frontend
Copy `.env.example` to `.env` and fill in your **Project URL** and **anon public key** (from **Project Settings -> API**):

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

Restart `npm run dev` (or set those two variables in Vercel/Netlify/Cloudflare Pages when deploying). The badge on the home screen will switch from **Local Mode** to **Online · Supabase Connected** automatically.

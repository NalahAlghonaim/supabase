# Supa Town

A real time multiplayer 3D town that the whole room builds together from their device.

Built at [Supabase Builder Day Hackathon](https://supabase.com/builderday/city/london) in London on 10 December 2026, placing 9th of 30.

Try it at [supabase-cyan-eta.vercel.app](https://supabase-cyan-eta.vercel.app).

## What it does

Players join with a selfie, which is turned into a line drawn avatar, and walk around a shared town with everyone else online. Anyone can sketch a building and pick a colour palette, and it is generated in 3D for the whole room to see. Avatars leave when their player does, but buildings stay, so the town keeps growing.

## Tech stack

- **JavaScript** with **Three.js** (WebGL) for the 3D world, avatars and buildings
- **Supabase** for Postgres with row level security, anonymous Auth, Realtime and Edge Functions
- **TypeScript** on Deno for the Edge Functions
- **Vercel** for hosting

## APIs used

- **Anthropic Messages API** with image input, to turn a selfie into an SVG face and a sketch into a 3D building
- **Supabase Realtime** presence and broadcast channels, for who is online and live movement
- **Browser MediaDevices and Canvas APIs**, for the front camera and the drawing pad

## How it works

1. The selfie goes to an Edge Function that returns an SVG, which is checked before it is saved and used as the avatar's head.
2. Movement is broadcast over a Realtime channel and smoothed on other screens, and presence decides which avatars are shown.
3. A sketch and palette go to a second Edge Function that returns a list of 3D shapes. The server places the building on the nearest free plot and saves it to Postgres, and every player sees it appear through the change feed.
4. Each world holds 25 players, and new players move into the next free world when one fills up.

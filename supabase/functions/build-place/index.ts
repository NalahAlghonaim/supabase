import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const shapes = ["box", "cylinder", "cone", "sphere"];

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

function num(v: unknown, lo: number, hi: number, fallback: number) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;
}

function prompt(want: string, palette: string[]) {
  return `This is a quick 2D drawing of a building or place someone wants in a toy town${want ? ` (they call it "${want}")` : ""}. Turn it into a small, charming low poly 3D model that keeps the shape and features of their drawing. People in the town are about 3 units tall.
Use only these colours, plus white #ffffff and dark #2b2b2b for small details: ${palette.join(", ")}.
Reply with JSON only, like {"name":"Rosie's Bakery","parts":[{"shape":"box","x":0,"y":1.5,"z":0,"w":5,"h":3,"d":4,"color":"${palette[0]}"},{"shape":"cone","x":0,"y":4,"z":0,"w":6,"h":2,"d":6,"color":"${palette[1]}"}]}.
shape is box, cylinder, cone or sphere. x, y, z are the centre of the part, with y = 0 the ground. w, h, d are width, height and depth (for cylinder, cone and sphere, w is the diameter).
Keep everything inside a 7 by 7 footprint around 0,0 and under 9 high. Use 8 to 25 parts: walls, roof, door, windows and the details from the drawing.
name is a short fun name for this place. If the drawing is unclear, make the closest friendly place.`;
}

const slots: [number, number][] = [];
for (const x of [-7, 7, -21, 21, -35, 35]) for (const z of [-7, 7, -21, 21, -35, 35]) slots.push([x, z]);

async function freeSlot(world: number, x: number, z: number) {
  const { data } = await db.from("places").select("x, z").eq("world", world);
  const taken = new Set((data ?? []).map((p) => `${Math.round(p.x)},${Math.round(p.z)}`));
  const open = slots.filter(([sx, sz]) => !taken.has(`${sx},${sz}`));
  if (open.length === 0) return null;
  open.sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z));
  return open[0];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: auth } = await db.auth.getUser(token);
  if (!auth.user) return reply({ error: "Not signed in" }, 401);

  const body = await req.json();
  const want = String(body.prompt ?? "").trim().slice(0, 60);
  const image = typeof body.image === "string" && body.image.length < 2_000_000 ? body.image : "";
  if (!image) return reply({ error: "Draw something first" }, 400);
  const palette = (Array.isArray(body.palette) ? body.palette : []).filter((c: unknown) => /^#[0-9a-f]{6}$/i.test(String(c))).slice(0, 6);
  if (palette.length < 2) palette.push("#f4d6a0", "#c0392b", "#7fb3d5");
  const { count } = await db.from("places").select("id", { count: "exact", head: true }).eq("user_id", auth.user.id);
  if ((count ?? 0) >= 5) return reply({ error: "You have built 5 places already" }, 400);
  const world = num(body.world, 1, 99, 1);
  const slot = await freeSlot(world, num(body.x, -40, 40, 0), num(body.z, -40, 40, 0));
  if (!slot) return reply({ error: "This town is full" }, 400);

  try {
    const response = await anthropic.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      output_config: { effort: "low" },
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } },
          { type: "text", text: prompt(want, palette) },
        ],
      }],
    });
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("Nothing came back");
    const raw = JSON.parse(match[0]);
    const parts = (Array.isArray(raw.parts) ? raw.parts : []).slice(0, 30).map((p: Record<string, unknown>) => ({
      shape: shapes.includes(String(p.shape)) ? p.shape : "box",
      x: num(p.x, -4, 4, 0), y: num(p.y, 0, 10, 1), z: num(p.z, -4, 4, 0),
      w: num(p.w, 0.1, 8, 1), h: num(p.h, 0.1, 9, 1), d: num(p.d, 0.1, 8, 1),
      color: /^#[0-9a-f]{6}$/i.test(String(p.color)) ? p.color : "#cccccc",
    }));
    if (parts.length === 0) throw new Error("Nothing came back");
    const { data: place, error } = await db.from("places").insert({
      user_id: auth.user.id,
      world,
      prompt: want || "drawing",
      name: String(raw.name || want || "New place").slice(0, 30),
      parts,
      x: slot[0],
      z: slot[1],
    }).select().single();
    if (error) throw error;
    return reply({ place });
  } catch (err) {
    return reply({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
});

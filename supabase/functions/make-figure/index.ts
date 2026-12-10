import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const prompt = `This is a selfie. Turn this person's face into a simple, friendly black line drawing that still looks like them, for the head of a stick figure.
Reply with JSON only, like {"svg":"<svg ...>...</svg>","walk":"stroll","vibe":"calm and curious"}.
The svg uses viewBox="0 0 200 200", black strokes only (stroke="#111", stroke-width 5 or 6, stroke-linecap="round", fill="none"), and only path, circle, ellipse and line elements.
Draw the head outline as a circle centred at 100,100 with radius about 88, then the hair, eyes, eyebrows, nose, mouth, and glasses, beard or earrings if they have them. Keep it under 25 elements.
walk is one of stroll, bounce, zoom, wobble, matching their expression. vibe is three or four kind plain words about their look.`;

const walks = ["stroll", "bounce", "zoom", "wobble"];
const allowed = /^(svg|path|circle|ellipse|line|g)$/;

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

function cleanSvg(svg: string) {
  const tags = [...svg.matchAll(/<\/?\s*([a-zA-Z]+)/g)].map((m) => m[1]);
  if (!svg.trim().startsWith("<svg") || tags.some((t) => !allowed.test(t))) throw new Error("Drawing came back in a bad shape");
  if (/on\w+\s*=|href|javascript|url\(/i.test(svg)) throw new Error("Drawing came back in a bad shape");
  return svg.includes("xmlns") ? svg : svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: auth } = await db.auth.getUser(token);
  if (!auth.user) return reply({ error: "Not signed in" }, 401);
  const { name, image } = await req.json();
  const clean = String(name ?? "").trim().slice(0, 20);
  if (!clean) return reply({ error: "Name missing" }, 400);
  const { data: row, error: saveError } = await db.from("figures")
    .upsert({ user_id: auth.user.id, name: clean, photo_path: "camera", status: "making", look: null }, { onConflict: "user_id" })
    .select("id").single();
  if (saveError || !row) return reply({ error: "Couldn't save your figure" }, 500);
  const id = row.id;

  try {
    if (typeof image !== "string" || image.length > 2_000_000) throw new Error("Photo missing");
    const response = await anthropic.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      output_config: { effort: "low" },
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } },
          { type: "text", text: prompt },
        ],
      }],
    });
    if (response.stop_reason === "refusal") throw new Error("Couldn't draw this one, try another photo");
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("No drawing came back");
    const raw = JSON.parse(match[0]);
    const look = {
      svg: cleanSvg(String(raw.svg ?? "")),
      walk: walks.includes(raw.walk) ? raw.walk : "stroll",
      vibe: String(raw.vibe ?? "").slice(0, 50),
    };
    await db.from("figures").update({ look, status: "ready" }).eq("id", id);
    return reply({ id, look });
  } catch (err) {
    await db.from("figures").update({ status: "failed" }).eq("id", id);
    return reply({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
});

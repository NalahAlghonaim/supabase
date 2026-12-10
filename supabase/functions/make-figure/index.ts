import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";
import { encodeBase64 } from "jsr:@std/encoding/base64";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const prompt = `This is a photo of a face someone drew on paper. They will become a stick figure in a 3D world, with this drawing as the head.
Reply with JSON only, like {"crop":{"x":0.2,"y":0.1,"size":0.6},"color":"#3b6fd8","height":1.0,"walk":"bounce","vibe":"cheeky and sleepy"}.
crop is the square around the drawn face, as fractions of the image width (x, size) and height (y), padded a little.
color is a body colour that suits the drawing. height is between 0.8 and 1.3. walk is one of stroll, bounce, zoom, wobble.
vibe is three or four plain words describing the face.`;

const walks = ["stroll", "bounce", "zoom", "wobble"];

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

function clamp(n: unknown, lo: number, hi: number, fallback: number) {
  const v = Number(n);
  return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;
}

function readLook(text: string) {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("No figure came back");
  const raw = JSON.parse(match[0]);
  const size = clamp(raw.crop?.size, 0.1, 1, 0.8);
  return {
    crop: { x: clamp(raw.crop?.x, 0, 1 - size, 0.1), y: clamp(raw.crop?.y, 0, 1, 0.1), size },
    color: /^#[0-9a-f]{6}$/i.test(raw.color) ? raw.color : "#333333",
    height: clamp(raw.height, 0.8, 1.3, 1),
    walk: walks.includes(raw.walk) ? raw.walk : "stroll",
    vibe: String(raw.vibe ?? "").slice(0, 50),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const { id } = await req.json();
  const { data: row } = await db.from("figures").select("photo_path").eq("id", id).single();
  if (!row) return reply({ error: "Figure not found" }, 404);

  try {
    const { data: file, error } = await db.storage.from("drawings").download(row.photo_path);
    if (error || !file) throw error ?? new Error("Photo missing");
    const data = encodeBase64(new Uint8Array(await file.arrayBuffer()));
    const response = await anthropic.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 1000,
      output_config: { effort: "low" },
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data } },
          { type: "text", text: prompt },
        ],
      }],
    });
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const look = readLook(text);
    await db.from("figures").update({ look, status: "ready" }).eq("id", id);
    return reply({ look });
  } catch (err) {
    await db.from("figures").update({ status: "failed" }).eq("id", id);
    return reply({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
});

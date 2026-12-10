import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";
import { encodeBase64 } from "jsr:@std/encoding/base64";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const prompt = `This is a photo of a hand drawing on paper. Give your three best guesses for the animal the person tried to draw, most likely first.
Reply with JSON only, like {"guesses":[{"animal":"fox","probability":62},{"animal":"dog","probability":25},{"animal":"cat","probability":13}],"reason":"pointy ears and a bushy tail"}.
The reason is a few plain words (under 8) on what in the drawing led to your first guess.
Use common lowercase animal names, three different animals, whole-number probabilities that add up to 100.
If it is not an animal, still give your three closest animals.`;

type Guess = { animal: string; probability: number };

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

function readGuesses(text: string): Guess[] {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("No guesses came back");
  const list: Guess[] = (JSON.parse(match[0]).guesses ?? []).slice(0, 3).map((g: Record<string, unknown>) => ({
    animal: String(g.animal ?? "").toLowerCase().slice(0, 40),
    probability: Math.max(0, Math.min(100, Number(g.probability) || 0)),
  }));
  if (list.length !== 3 || list.some((g) => !g.animal)) throw new Error("Guesses were incomplete");
  list.sort((a, b) => b.probability - a.probability);
  const total = list.reduce((sum, g) => sum + g.probability, 0) || 1;
  const scaled = list.map((g) => ({ animal: g.animal, probability: Math.round((g.probability / total) * 100) }));
  scaled[0].probability += 100 - scaled.reduce((sum, g) => sum + g.probability, 0);
  return scaled;
}

function readReason(text: string): string | null {
  const match = text.match(/\{[\s\S]*\}/);
  const reason = match ? String(JSON.parse(match[0]).reason ?? "").trim() : "";
  return reason ? reason.slice(0, 80) : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const { id } = await req.json();
  const { data: row } = await db.from("drawings").select("photo_path").eq("id", id).single();
  if (!row) return reply({ error: "Drawing not found" }, 404);

  try {
    const { data: file, error } = await db.storage.from("drawings").download(row.photo_path);
    if (error || !file) throw error ?? new Error("Photo missing");
    const data = encodeBase64(new Uint8Array(await file.arrayBuffer()));
    const response = await anthropic.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 2000,
      output_config: { effort: "low" },
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data } },
          { type: "text", text: prompt },
        ],
      }],
    });
    if (response.stop_reason === "refusal") throw new Error("Couldn't guess this one");
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const guesses = readGuesses(text);
    const reason = readReason(text);
    await db.from("drawings").update({ guesses, reason, status: "choosing" }).eq("id", id);
    return reply({ guesses });
  } catch (err) {
    await db.from("drawings").update({ status: "failed" }).eq("id", id);
    return reply({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
});

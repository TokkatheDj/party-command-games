import type { Context, Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { createHash, timingSafeEqual } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";

function buildPrompt(criteria: any, requesterName: string) {
  const mechanics = (criteria.mechanics || []).join(", ");
  const lines = [
    `You are generating exactly ONE self-contained HTML app for "Build My App", a tool that turns a one-line idea into a playable web app.`,
    ``,
    `App type: ${criteria.app_type || "unspecified"}`,
    criteria.theme ? `Theme/subject: ${criteria.theme}` : "",
    `Target age range: ${criteria.age_range || "All ages"}`,
    `Visual color vibe: ${criteria.color_vibe || "Bright & Playful"}`,
    `One-line idea: ${criteria.idea}`,
    mechanics ? `Requested mechanics: ${mechanics}` : "",
    criteria.difficulty ? `Difficulty: ${criteria.difficulty}` : "",
    criteria.tech_requests ? `Specific technical requests: ${criteria.tech_requests}` : "",
    criteria.inspired_by ? `Should feel similar in spirit to: ${criteria.inspired_by}` : "",
    requesterName ? `Requested by: ${requesterName}` : "",
    ``,
    `OUTPUT FORMAT -- this is the single most important rule:`,
    `Respond with ONLY the complete, raw contents of one HTML file. No markdown code fences, no explanation before or after, no commentary. Your entire response must be valid to save directly as a .html file.`,
    ``,
    `MANDATORY HTML APP CONVENTIONS:`,
    `- First line of the file must be: <!-- CONCEPT: one-sentence description -->`,
    `- Must include this exact viewport meta tag verbatim: <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">`,
    `- Single self-contained HTML file: all CSS and JS inline, no external dependencies, no CDN links, no external fonts or images. There is no server and no internet access available to the app -- if the request mentions "online" or networked multiplayer, build local same-device pass-and-play or split-screen multiplayer instead.`,
    `- Always include this universal reset: * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }`,
    `- Always include this on html, body: margin: 0; padding: 0; touch-action: manipulation; user-select: none; -webkit-user-select: none;`,
    `- Use CSS custom properties (:root { --var: value; }) for theme colors.`,
    `- Vanilla JS only, in one <script> tag at the end of <body>.`,
    `- Mobile-first: works at 375px wide with no horizontal scroll, all tap targets >= 44px, no hover-only interactions.`,
    `- If you persist any state, use localStorage with keys namespaced as 'build-my-app-{key}'.`,
    `- Give the app a clear on-screen title and, if it's a game or puzzle, a way to restart/reset.`,
    `- Match the visual vibe requested above using colors, not just a label in a comment.`,
    ``,
    `MAKE IT FEEL FINISHED, NOT JUST FUNCTIONAL:`,
    `- Add short sound effects for key interactions, synthesized live with the Web Audio API -- no external audio files.`,
    `- Animate state changes instead of snapping: CSS transitions/keyframes or a JS easing loop.`,
    `- Give it a title/start screen with a clear call-to-action button, and a real win/complete/game-over state with a way to play again.`,
    `- Any illustration or drawn asset should be shaded/filled and use the full color palette, not a thin outline sketch.`,
    ``,
    `FAIR TO PLAY -- the player must never get stuck with no way to win:`,
    `- If the app has a maze or grid that the player moves through, the maze must have loops: never a "perfect" maze with only one route between places. After carving it (e.g. recursive backtracking), give every dead end a second exit and open a few extra walls, so there is always another way around any enemy or obstacle.`,
    `- Moving enemies must never be able to permanently block the only path to something the player has to reach. Place every required item where the player can actually get to it, and never spawn an enemy on or right next to the player's start.`,
    ``,
    `Build the complete, working app in one pass -- do not ask clarifying questions, do not produce placeholder or skeleton code.`,
  ];
  return lines.filter(Boolean).join("\n");
}

function extractHtml(text: string) {
  let html = (text || "").trim();
  html = html.replace(/^```(?:html)?\s*\n?/i, "").replace(/```\s*$/, "").trim();
  return html;
}

// What the customer gets back from one builder reply: the app, or the message to show.
// A reply cut off at max_tokens still contains "<html", so checking for that alone sent a
// half-written app to someone who had paid. Thinking counts toward max_tokens too, so a long
// app can run out before </html>. A declined request (stop_reason "refusal") has no app.
function appFromReply(data: any): { html?: string; message?: string } {
  const reason = data?.stop_reason;
  if (reason === "refusal") {
    return { message: "The builder can't make that one. Try a different idea." };
  }
  if (reason === "max_tokens") {
    return { message: "That app came out too big to finish in one build. Try a simpler idea, or fewer features, and build again." };
  }
  const rawText = (data?.content || [])
    .filter((block: any) => block.type === "text")
    .map((block: any) => block.text || "")
    .join("");
  const html = extractHtml(rawText);
  if (!html || !/<html/i.test(html) || !/<\/html>\s*$/i.test(html)) {
    return { message: "The builder didn't return a usable app. Try simplifying your idea and building again." };
  }
  return { html };
}

function slugify(text: string) {
  return (
    (text || "app")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "app"
  );
}

async function createSite(token: string, baseName: string) {
  let lastError = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const name = attempt === 0 ? baseName : `${baseName}-${Math.random().toString(36).slice(2, 6)}`;
    const resp = await fetch("https://api.netlify.com/api/v1/sites", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ name }),
    });
    if (resp.ok) return await resp.json();
    lastError = await resp.text();
    if (resp.status !== 422) break;
  }
  throw new Error(`Site creation failed: ${lastError.slice(0, 300)}`);
}

async function deployHtmlToSite(token: string, site: any, html: string) {
  const sha1 = createHash("sha1").update(html, "utf8").digest("hex");

  const deployResp = await fetch(`https://api.netlify.com/api/v1/sites/${site.id}/deploys`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ files: { "/index.html": sha1 } }),
  });
  if (!deployResp.ok) {
    const errText = await deployResp.text();
    throw new Error(`Deploy creation failed: ${errText.slice(0, 300)}`);
  }
  const deploy = await deployResp.json();

  if (Array.isArray(deploy.required) && deploy.required.includes(sha1)) {
    const uploadResp = await fetch(
      `https://api.netlify.com/api/v1/deploys/${deploy.id}/files/index.html`,
      {
        method: "PUT",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/octet-stream",
        },
        body: html,
      }
    );
    if (!uploadResp.ok) {
      const errText = await uploadResp.text();
      throw new Error(`File upload failed: ${errText.slice(0, 300)}`);
    }
  }

  let liveUrl = site.ssl_url || site.url || `https://${site.name}.netlify.app`;
  for (let i = 0; i < 10; i++) {
    const statusResp = await fetch(
      `https://api.netlify.com/api/v1/sites/${site.id}/deploys/${deploy.id}`,
      { headers: { authorization: `Bearer ${token}` } }
    );
    if (statusResp.ok) {
      const d = await statusResp.json();
      if (d.state === "ready") {
        liveUrl = d.ssl_url || d.deploy_ssl_url || liveUrl;
        break;
      }
    }
    await new Promise((r) => setTimeout(r, 1000));
  }

  return liveUrl;
}

// ---------------------------------------------------------------- guards
// Added 29 Sep 2026. This endpoint spends Anthropic credit and creates
// Netlify sites, and it was open to anyone who found it. Three gates, all
// before any money is spent:
//   1. an ORDER CODE - the owner texts it to a customer after they pay. Set it as
//      BUILD_ORDER_CODE in Netlify's environment; with none set, ordering is
//      closed rather than open.
//   2. DAILY LIMITS - BUILD_DAILY_LIMIT builds a day in total (default 10) and
//      BUILD_PERSON_LIMIT per visitor address (default 3).
//   3. SANE INPUT - a build id we have never seen (so nobody can overwrite
//      someone else's build) and every field cut to the page's own lengths.

function sameCode(given: string, want: string) {
  // hashed first so the comparison takes the same time whatever the input;
  // capitals ignored, because a customer typing "green-dragon" is right
  const a = createHash("sha256").update((given || "").toUpperCase()).digest();
  const b = createHash("sha256").update((want || "").trim().toUpperCase()).digest();
  return timingSafeEqual(a, b);
}

function clip(v: any, n: number) {
  return typeof v === "string" ? v.slice(0, n) : "";
}

function cleanCriteria(c: any) {
  return {
    app_type: clip(c.app_type, 40),
    theme: clip(c.theme, 60),
    age_range: clip(c.age_range, 30),
    color_vibe: clip(c.color_vibe, 40),
    idea: clip(c.idea, 200),
    difficulty: clip(c.difficulty, 20),
    mechanics: (Array.isArray(c.mechanics) ? c.mechanics : []).slice(0, 12).map((m: any) => clip(m, 40)),
    tech_requests: clip(c.tech_requests, 300),
    inspired_by: clip(c.inspired_by, 100),
  };
}

async function underLimits(ip: string) {
  const limits = getStore("build-limits");
  const day = new Date().toISOString().slice(0, 10);
  const perDay = Number(Netlify.env.get("BUILD_DAILY_LIMIT") || 10);
  const perPerson = Number(Netlify.env.get("BUILD_PERSON_LIMIT") || 3);
  const ipKey = createHash("sha256").update(ip || "unknown").digest("hex").slice(0, 16);
  const total = Number((await limits.get(`${day}/total`)) || 0);
  const mine = Number((await limits.get(`${day}/ip-${ipKey}`)) || 0);
  if (total >= perDay) return "Today's builds are all used up. Please try again tomorrow.";
  if (mine >= perPerson) return "You've reached today's build limit. Please try again tomorrow.";
  await limits.set(`${day}/total`, String(total + 1));
  await limits.set(`${day}/ip-${ipKey}`, String(mine + 1));
  return null;
}

export default async (req: Request, context: Context) => {
  const store = getStore("build-requests");
  let body: any;
  try {
    body = await req.json();
  } catch {
    return;
  }
  const { id, requester_name, skip_publish, order_code } = body || {};
  // a fresh id only: never write over a build somebody else started
  if (typeof id !== "string" || !/^[A-Za-z0-9-]{8,80}$/.test(id)) return;
  if (await store.get(id)) return;
  if (!body.criteria || !body.criteria.idea) return;
  const criteria = cleanCriteria(body.criteria);
  if (!criteria.idea.trim()) return;

  const wantCode = Netlify.env.get("BUILD_ORDER_CODE");
  if (!wantCode) {
    await store.setJSON(id, { status: "error", message: "Orders are paused right now. Please check back soon." });
    return;
  }
  if (!sameCode(String(order_code || "").trim(), wantCode)) {
    await store.setJSON(id, { status: "error", message: "That order code isn't right. It's the code you were sent after paying." });
    return;
  }
  const limited = await underLimits(context.ip || "");
  if (limited) {
    await store.setJSON(id, { status: "error", message: limited });
    return;
  }

  await store.setJSON(id, { status: "pending", startedAt: Date.now() });

  try {
    const apiKey = Netlify.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) {
      await store.setJSON(id, { status: "error", message: "Builder isn't configured with an API key yet." });
      return;
    }

    const prompt = buildPrompt(criteria, clip(requester_name, 30));
    // Streamed so a long build can't hit an HTTP timeout. 16000 tokens was too few: the
    // model's thinking counts toward max_tokens, and a small game ran out before </html>.
    // 48000 still finishes well inside a background function's 15 minutes.
    const client = new Anthropic({ apiKey, maxRetries: 1 });
    let data: Anthropic.Message;
    try {
      data = await client.messages
        .stream({
          model: "claude-sonnet-5",
          max_tokens: 48000,
          messages: [{ role: "user", content: prompt }],
        })
        .finalMessage();
    } catch (err) {
      if (err instanceof Anthropic.APIError) {
        // detail stays in the function log -- upstream bodies can name the provider/model
        console.error(`builder API error (${err.status}): ${String(err.message).slice(0, 400)}`);
        await store.setJSON(id, {
          status: "error",
          message: `The builder couldn't be reached (error ${err.status ?? "network"}). Try again in a bit.`,
        });
        return;
      }
      throw err;
    }

    const reply = appFromReply(data);
    if (!reply.html) {
      console.error(`builder reply unusable: stop_reason=${data?.stop_reason}`);
      await store.setJSON(id, { status: "error", message: reply.message });
      return;
    }
    const html = reply.html;

    let liveUrl: string | null = null;
    let publishError: string | null = null;
    try {
      const deployToken = Netlify.env.get("NETLIFY_DEPLOY_TOKEN");
      if (skip_publish) {
        publishError = null;
      } else if (deployToken) {
        const baseName = `${slugify(criteria.idea)}-${Math.random().toString(36).slice(2, 6)}`;
        const site = await createSite(deployToken, baseName);
        liveUrl = await deployHtmlToSite(deployToken, site, html);
      } else {
        publishError = "Publishing isn't configured yet.";
      }
    } catch (err: any) {
      publishError = String(err?.message || err);
    }

    await store.setJSON(id, { status: "done", html, liveUrl, publishError, finishedAt: Date.now() });
  } catch (err: any) {
    // same reason as above -- raw errors can carry the provider host name
    console.error("build failed:", String(err?.stack || err?.message || err));
    await store.setJSON(id, {
      status: "error",
      message: "Something went wrong building your app. Try again in a bit.",
    });
  }
};

export const config: Config = { path: "/api/generate" };

import express from "express";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import sharp from "sharp";
import { EdgeTTS } from "node-edge-tts";
import ffmpegPath from "ffmpeg-static";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";

const app = express();
app.use(express.json({ limit: "1mb" }));function requireJarvisAuth(req, res, next) {
  const expected = process.env.JARVIS_ACCESS_TOKEN;

  if (!expected) {
    return res.status(503).json({
      error: "JARVIS_ACCESS_TOKEN is not configured"
    });
  }

  const header = req.get("authorization") || "";
  const supplied = header.startsWith("Bearer ")
    ? header.slice(7).trim()
    : "";

  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);

  if (!supplied || a.length !== b.length ||
      !timingSafeEqual(a, b)) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  next();
}

const VIDEO_DIR = path.join(os.tmpdir(), "jarvis-videos");
await fs.mkdir(VIDEO_DIR, { recursive: true });
app.use("/videos", express.static(VIDEO_DIR));

const esc = s => String(s).replace(/[<>&'"]/g, c => ({"<":"&lt;",">":"&gt;","&":"&amp;","'":"&apos;",'"':"&quot;"}[c]));
function splitIdea(idea, count) {
  const parts = String(idea).split(/[।.!?]+/).map(x => x.trim()).filter(Boolean);
  return Array.from({length:count}, (_,i) => parts[i % Math.max(parts.length,1)] || idea);
}

function makeSvg(text, i, n, w, h, style) {
  const fsize = w === 720 ? 30 : 42;
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = "";

  for (const word of words) {
    if ((line + " " + word).trim().length > 25 && line) {
      lines.push(line);
      line = word;
    } else {
      line = (line + " " + word).trim();
    }
  }
  if (line) lines.push(line);

  const captions = lines.slice(0, 3).map((x, j) =>
    `<text x="${w/2}" y="${h*.76+j*fsize*1.2}" text-anchor="middle" font-family="Noto Sans Devanagari, sans-serif" font-size="${fsize}" font-weight="bold" fill="#172033">${esc(x)}</text>`
  ).join("");

  const pose = (Math.floor(i/ 3) + i) % 3;
const talking = i % 6 < 3;
const smile = "M -9 8 Q 0 2 9 8";
const openMouth = "M -9 5 Q 0 20 9 5";
const mouthA = talking ? openMouth : smile;
const mouthB = i % 6 >= 3 ? openMouth : smile;
const armA = pose === 1 ? 28 : pose === 2 ? -30 : -18;
const armB = pose === 2 ? -28 : pose === 1 ? 30 : 18;
const bounce = Math.sin(i * Math.PI / 3) * 7;
const sway = Math.sin(i * Math.PI / 3) * 6;
const jump = (pose === 1 ? -8 : 0) + bounce;
  function character(x, color, shirt, arm, mouth, flip) {
  return `
    <g transform="translate(${x} ${h*.48+jump}) scale(${flip} 1)">
      <ellipse cx="0" cy="115" rx="48" ry="12"
        fill="#172033" opacity=".18"/>

      <path d="M-18 72 L-25 108 M18 72 L25 108"
        stroke="#263247" stroke-width="12"
        stroke-linecap="round"/>

      <path d="M-25 108 L-42 110 M25 108 L42 110"
        stroke="#263247" stroke-width="9"
        stroke-linecap="round"/>

      <rect x="-39" y="28" width="78" height="60"
        rx="22" fill="${shirt}"/>

      <path d="M-35 42 Q${-35+arm/2} 52 ${arm} 62"
        stroke="${color}" stroke-width="13"
        stroke-linecap="round" fill="none"/>

      <path d="M35 42 Q${35-arm/2} 52 ${-arm} 62"
        stroke="${color}" stroke-width="13"
        stroke-linecap="round" fill="none"/>

      <circle cx="${arm}" cy="62" r="8" fill="#ffd9b8"/>
      <circle cx="${-arm}" cy="62" r="8" fill="#ffd9b8"/>

      <circle cx="0" cy="-8" r="34"
        fill="#ffd9b8" stroke="#263247" stroke-width="4"/>

      <path d="M-32 -20 Q-35 -58 0 -48 Q35 -58 32 -20"
        fill="#263247"/>

      <ellipse cx="-13" cy="-8" rx="9" ry="12" fill="white"/>
      <ellipse cx="13" cy="-8" rx="9" ry="12" fill="white"/>

      <circle cx="-13" cy="-7" r="4" fill="#172033"/>
      <circle cx="13" cy="-7" r="4" fill="#172033"/>

        ${mouth === openMouth
        ? `<ellipse cx="0" cy="8" rx="8" ry="11" fill="#7a2635"/>`
        : `<path d="${mouth}" fill="none" stroke="#263247" stroke-width="4" stroke-linecap="round"/>`
      }


      <circle cx="-24" cy="12" r="6" fill="#ff9b9b" opacity=".7"/>
      <circle cx="24" cy="12" r="6" fill="#ff9b9b" opacity=".7"/>
    </g>`;
}

  return `
  <svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs>
      <linearGradient id="bg" x2="0" y2="1">
        <stop stop-color="#b9e7ff"/>
        <stop offset="1" stop-color="#fff0c7"/>
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#bg)"/>
    <circle cx="${w*.15}" cy="${h*.16}" r="45" fill="#fff5a8"/>
    <path d="M0 ${h*.68} Q${w*.5} ${h*.58} ${w} ${h*.68} V${h} H0Z" fill="#8ed58b"/>
    ${character(w*.34, "#f2b36d", "#3478d4", armA, mouthA, 1)}
    ${character(w*.68, "#f4c6a0", "#e85d75", armB, mouthB, -1)}
    <rect x="${w*.06}" y="${h*.70}" width="${w*.88}" height="${h*.22}" rx="22" fill="white" opacity=".90"/>
    ${captions}
    <text x="${w*.05}" y="${h*.96}" font-size="18" fill="#263247">JARVIS CARTOON</text>
  </svg>`;
}

function ffmpeg(args) {
  return new Promise((resolve,reject)=>{
    const p=spawn(ffmpegPath,args); let err="";
    p.stderr.on("data",d=>err+=d.toString());
    p.on("error",reject); p.on("close",c=>c===0?resolve():reject(new Error(err.slice(-1500)||`FFmpeg exit ${c}`)));
  });
}

function parseDialogues(idea) {
  const lines = String(idea)
    .split(/\r?\n/)
    .map(x => x.trim())
    .filter(Boolean);

  const dialogues = [];

  for (const line of lines) {
    const match = line.match(
      /^(पुरुष|महिला|लड़का|लड़की|male|female)\s*[:：-]\s*(.*)$/i
    );

    if (match) {
      const female = /महिला|लड़की|female/i.test(match[1]);
      dialogues.push({
        text: match[2],
        voice: female ? "hi-IN-SwaraNeural" : "hi-IN-MadhurNeural"
      });
    } else {
      dialogues.push({
        text: line,
        voice: dialogues.length % 2 === 0
          ? "hi-IN-MadhurNeural"
          : "hi-IN-SwaraNeural"
      });
    }
  }

  return dialogues;
}

async function createVideo({
  idea,
  duration_seconds = 20,
  style = "रंगीन 2D कार्टून",
  aspect_ratio = "9:16"
}) {
  const id = randomUUID();
  const work = path.join(os.tmpdir(), `jarvis-${id}`);
  await fs.mkdir(work, { recursive: true });

  const [w, h] = aspect_ratio === "16:9"
    ? [1280, 720]
    : aspect_ratio === "1:1"
      ? [720, 720]
      : [720, 1280];

  const n = Math.max(2, Math.min(8, Math.ceil(duration_seconds / 8)));
  const scenes = splitIdea(idea, n);
  const each = duration_seconds / n;
  const list = path.join(work, "list.txt");
  const audioList = path.join(work, "audio-list.txt");

  try {
    const entries = [];
const fps = 8;
const totalFrames = Math.ceil(duration_seconds * fps);
const framesPerScene = Math.ceil(totalFrames / n);

for (let frame = 0; frame < totalFrames; frame++) {
  const sceneIndex = Math.min(
    n - 1,
    Math.floor(frame / framesPerScene)
  );

  const png = path.join(
    work,
    `frame-${String(frame).padStart(4, "0")}.png`
  );

  await sharp(
    Buffer.from(
      makeSvg(scenes[sceneIndex], frame, n, w, h, style)
    )
  ).png().toFile(png);

  entries.push(`file '${png}'`);
  entries.push(`duration ${(1 / fps).toFixed(3)}`);
}

const lastFrame = path.join(
  work,
  `frame-${String(totalFrames - 1).padStart(4, "0")}.png`
);

entries.push(`file '${lastFrame}'`);
await fs.writeFile(list, entries.join("\n"));
const dialogues = parseDialogues(idea);

if (!dialogues.length) {
  throw new Error("कहानी में संवाद नहीं मिले");
}
    const audioFiles = [];

    for (let i = 0; i < dialogues.length; i++) {
      const audio = path.join(work, `voice-${i}.mp3`);

      const tts = new EdgeTTS({
        voice: dialogues[i].voice,
        lang: "hi-IN",
        timeout: 60000
      });

      await tts.ttsPromise(dialogues[i].text, audio);
      audioFiles.push(audio);
    }

    await fs.writeFile(
      audioList,
      audioFiles.map(file => `file '${file}'`).join("\n")
    );

    const joinedAudio = path.join(work, "voice.mp3");

    await ffmpeg([
      "-y", "-f", "concat", "-safe", "0",
      "-i", audioList,
      "-c:a", "libmp3lame",
      joinedAudio
    ]);

    const silent = path.join(work, "silent.mp4");

    await ffmpeg([
      "-y", "-f", "concat", "-safe", "0",
      "-i", list,
      "-vf", "fps=24,format=yuv420p",
      "-c:v", "libx264",
      "-preset", "ultrafast",
      "-t", String(duration_seconds),
      silent
    ]);

    const out = path.join(VIDEO_DIR, `${id}.mp4`);

    await ffmpeg([
      "-y",
      "-i", silent,
      "-i", joinedAudio,
      "-map", "0:v:0",
      "-map", "1:a:0",
      "-af", "apad",
      "-t", String(duration_seconds),
      "-c:v", "copy",
      "-c:a", "aac",
      "-b:a", "128k",
      "-movflags", "+faststart",
      out
    ]);

    return {
      id,
      video_url: `/videos/${id}.mp4`,
      duration_seconds,
      scenes: n,
      audio: "Hindi male and female voices",
      note: "हिंदी आवाज़ वाला कार्टून वीडियो तैयार हुआ।"
    };

  } finally {
    await fs.rm(work, {
      recursive: true,
      force: true
    }).catch(() => {});
  }
}

app.get("/", (_req, res) => res.sendFile(path.join(process.cwd(), "index.html")));
app.get("/health",(_req,res)=>res.json({ok:true,name:"JARVIS Cartoon Video Maker",video_engine:"local-ffmpeg",message:"Basic 2D cartoon MP4 generation is ready."}));
app.post("/api/create-video",async(req,res)=>{
  try {
    const input=z.object({idea:z.string().min(3).max(3000),duration_seconds:z.number().int().min(5).max(60).optional(),style:z.string().max(80).optional(),aspect_ratio:z.enum(["9:16","16:9","1:1"]).optional()}).parse(req.body);
    const result=await createVideo(input), base=process.env.RENDER_EXTERNAL_URL||`${req.protocol}://${req.get("host")}`;
    res.json({...result,video_url:base+result.video_url});
  } catch(e){res.status(400).json({error:e.message||"Video creation failed"});}
});

function buildServer(){
  const s=new McpServer({name:"jarvis-cartoon-video-maker",version:"1.0.0"});
  s.tool("check_setup","Check local cartoon video engine.",{},async()=>({content:[{type:"text",text:"वीडियो इंजन तैयार है। यह बेसिक 2D कार्टून MP4 बना सकता है।"}]}));
  s.tool("plan_cartoon_video","Create a Hindi scene plan.",{idea:z.string().min(3),duration_seconds:z.number().int().min(5).max(60).default(20)},async({idea,duration_seconds})=>({content:[{type:"text",text:JSON.stringify({title:"JARVIS वीडियो योजना",idea,duration_seconds,scenes:splitIdea(idea,Math.max(2,Math.min(8,Math.ceil(duration_seconds/8))))},null,2)}]}));
  s.tool("create_cartoon_video","Create a basic 2D cartoon MP4.",{idea:z.string().min(3).max(3000),duration_seconds:z.number().int().min(5).max(60).default(20),style:z.string().default("रंगीन 2D कार्टून"),aspect_ratio:z.enum(["9:16","16:9","1:1"]).default("9:16")},async(input)=>{
    try { const r=await createVideo(input), base=process.env.RENDER_EXTERNAL_URL||""; if(base)r.video_url=base+r.video_url; return {content:[{type:"text",text:JSON.stringify(r,null,2)}]}; }
    catch(e){return {isError:true,content:[{type:"text",text:`वीडियो नहीं बन पाया: ${e.message}`} ]};}
  });
  return s;
}
app.all("/mcp",requireJarvisAuth,async(req,res)=>{
  try { const server=buildServer(), transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined});
    res.on("close",()=>{transport.close();server.close();});
    await server.connect(transport); await transport.handleRequest(req,res,req.body);
  } catch(e){console.error("MCP error:",e);if(!res.headersSent)res.status(500).json({error:"MCP request failed"});}
});

app.post("/api/create-ai-video", async (req, res) => {
  try {
    const key = process.env.MAGIC_HOUR_API_KEY;
    if (!key) {
      return res.status(500).json({ error: "Magic Hour API key नहीं मिली" });
    }

    const input = z.object({
      idea: z.string().min(3).max(3000),
      aspect_ratio: z.enum(["9:16", "16:9", "1:1"]).default("9:16")
    }).parse(req.body);

    const response = await fetch(
      "https://api.magichour.ai/v1/text-to-video",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${key}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          name: "JARVIS Cartoon Video",
          end_seconds: 3,
          aspect_ratio: input.aspect_ratio,
          resolution: "480p",
          model: "ltx-2.5",
          audio: true,
          style: {
            prompt: `Create a colorful professional animated cartoon video with expressive characters, natural body movement, changing scene and cinematic camera movement. Story: ${input.idea}`
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.message || "Magic Hour से वीडियो नहीं बन पाया"
      });
    }

    res.json({
      success: true,
      project_id: data.id,
      credits_charged: data.credits_charged,
      message: "AI वीडियो बनना शुरू हो गया है।"
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/ai-video-status/:id", async (req, res) => {
  try {
    const key = process.env.MAGIC_HOUR_API_KEY;
    if (!key) {
      return res.status(500).json({ error: "API key नहीं मिली" });
    }

    const id = String(req.params.id || "").trim();

    const response = await fetch(
      `https://api.magichour.ai/v1/video-projects/${encodeURIComponent(id)}`,
      {
        headers: {
          "Authorization": `Bearer ${key}`
        }
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.message || "वीडियो की स्थिति नहीं मिली"
      });
    }

    res.json({
      success: true,
      project_id: data.id,
      status: data.status,
      video_url: data.downloads?.[0]?.url || data.download?.url || null,
      error: data.error?.message || null
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

const port=Number(process.env.PORT||3000);
app.listen(port,()=>console.log(`JARVIS running on ${port}`));

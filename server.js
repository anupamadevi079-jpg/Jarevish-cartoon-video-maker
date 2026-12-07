import express from "express";
import { randomUUID } from "node:crypto";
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
app.use(express.json({ limit: "1mb" }));
const VIDEO_DIR = path.join(os.tmpdir(), "jarvis-videos");
await fs.mkdir(VIDEO_DIR, { recursive: true });
app.use("/videos", express.static(VIDEO_DIR));

const esc = s => String(s).replace(/[<>&'"]/g, c => ({"<":"&lt;",">":"&gt;","&":"&amp;","'":"&apos;",'"':"&quot;"}[c]));
function splitIdea(idea, count) {
  const parts = String(idea).split(/[।.!?]+/).map(x => x.trim()).filter(Boolean);
  return Array.from({length:count}, (_,i) => parts[i % Math.max(parts.length,1)] || idea);
}
function makeSvg(text, i, n, w, h, style) {
  const fsiz = w === 720 ? 32 : 44;
  const words = String(text).split(/\s+/), lines = [];
  let line = "";
  for (const word of words) {
    if ((line + " " + word).trim().length > 25 && line) { lines.push(line); line = word; }
    else line = (line + " " + word).trim();
  }
  if (line) lines.push(line);
  const captions = lines.slice(0,4).map((x,j)=>`<text x="${w/2}" y="${h*.70+j*fsiz*1.3}" text-anchor="middle" font-family="Noto Sans Devanagari, Mangal, sans-serif" font-size="${fsiz}" font-weight="bold" fill="#172033">${esc(x)}</text>`).join("");
  const a = String(style).includes("रात") ? "#172848" : "#fceabb";
  const b = String(style).includes("रात") ? "#4b6cb7" : "#f8b500";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs><linearGradient id="g"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#g)"/><circle cx="${w*.18}" cy="${h*.16}" r="${h*.07}" fill="#fff4bd"/>
  <path d="M0 ${h*.55} Q${w*.25} ${h*.38} ${w*.5} ${h*.55} T${w} ${h*.55} V${h} H0Z" fill="#fff" opacity=".3"/>
  <g transform="translate(${w/2},${h*.32})"><ellipse cy="${h*.10}" rx="${h*.11}" ry="${h*.13}" fill="#f2bd91" stroke="#263247" stroke-width="5"/>
  <path d="M-${h*.12} ${h*.02} Q0 -${h*.17} ${h*.12} ${h*.02}" fill="none" stroke="#263247" stroke-width="12" stroke-linecap="round"/>
  <circle cx="-12" cy="${h*.09}" r="5" fill="#263247"/><circle cx="12" cy="${h*.09}" r="5" fill="#263247"/>
  <path d="M-${h*.12} ${h*.24} Q0 ${h*.18} ${h*.12} ${h*.24} L${h*.16} ${h*.46} H-${h*.16}Z" fill="#3977c3" stroke="#263247" stroke-width="5"/></g>
  <rect x="${w*.05}" y="${h*.61}" width="${w*.9}" height="${h*.29}" rx="24" fill="#fff" opacity=".88"/>${captions}
  <text x="${w*.05}" y="${h*.96}" font-size="18" fill="#263247">JARVIS • Scene ${i+1}/${n}</text></svg>`;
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

    for (let i = 0; i < n; i++) {
      const png = path.join(work, `scene-${i}.png`);

      await sharp(
        Buffer.from(makeSvg(scenes[i], i, n, w, h, style))
      ).png().toFile(png);

      entries.push(`file '${png}'`);
      entries.push(`duration ${each.toFixed(3)}`);
    }

    entries.push(`file '${path.join(work, `scene-${n - 1}.png`)}'`);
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
app.all("/mcp",async(req,res)=>{
  try { const server=buildServer(), transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined});
    res.on("close",()=>{transport.close();server.close();});
    await server.connect(transport); await transport.handleRequest(req,res,req.body);
  } catch(e){console.error("MCP error:",e);if(!res.headersSent)res.status(500).json({error:"MCP request failed"});}
});
const port=Number(process.env.PORT||3000);
app.listen(port,()=>console.log(`JARVIS running on ${port}`));

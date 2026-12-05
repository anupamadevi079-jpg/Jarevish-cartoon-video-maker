import express from "express";
import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

const app = express();
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    name: "JARVIS Cartoon Video Maker",
    note: "Starter MCP server. Video generation provider is not configured by default."
  });
});

function buildServer() {
  const server = new McpServer({
    name: "jarvis-cartoon-video-maker",
    version: "0.1.0"
  });

  server.tool(
    "check_setup",
    "Check whether a video-generation provider has been configured.",
    {},
    async () => {
      const configured = Boolean(process.env.VIDEO_API_URL && process.env.VIDEO_API_KEY);
      return {
        content: [{
          type: "text",
          text: configured
            ? "वीडियो API की सेटिंग मौजूद है। ध्यान दें: provider-specific integration अभी जोड़ना बाकी हो सकता है।"
            : "अभी कोई वीडियो API कॉन्फ़िगर नहीं है। यह starter फिलहाल कहानी/सीन/डायलॉग की योजना बना सकता है, तैयार MP4 नहीं बना सकता।"
        }]
      };
    }
  );

  server.tool(
    "plan_cartoon_video",
    "Create a Hindi production plan for a short cartoon video.",
    {
      idea: z.string().min(3).describe("User's video idea in Hindi or any language"),
      duration_seconds: z.number().int().min(5).max(180).default(30),
      style: z.string().default("रंगीन 3D कार्टून"),
      aspect_ratio: z.enum(["9:16", "16:9", "1:1"]).default("9:16"),
      voice_style: z.string().default("हर किरदार की अलग हिंदी आवाज़")
    },
    async ({ idea, duration_seconds, style, aspect_ratio, voice_style }) => {
      const sceneCount = Math.max(2, Math.min(8, Math.ceil(duration_seconds / 8)));
      const plan = {
        title: "JARVIS वीडियो प्लान",
        idea,
        duration_seconds,
        style,
        aspect_ratio,
        voice_style,
        scenes: Array.from({ length: sceneCount }, (_, i) => ({
          scene: i + 1,
          duration_seconds: Math.floor(duration_seconds / sceneCount) + (i < duration_seconds % sceneCount ? 1 : 0),
          visual_prompt: `${style} में "${idea}" पर आधारित सीन ${i + 1}। सभी दृश्यों में पात्रों का चेहरा, कपड़े और रंग एक जैसे रखें।`,
          dialogue: "इस सीन के लिए छोटा, स्वाभाविक हिंदी संवाद लिखें।",
          audio: `${voice_style}; साफ आवाज़, हल्का बैकग्राउंड संगीत।`,
          animation: "कैरेक्टर की स्वाभाविक बॉडी मूवमेंट और संवाद के अनुसार लिप-सिंक।"
        }))
      };
      return {
        content: [{
          type: "text",
          text: "यह वीडियो निर्माण की योजना है, तैयार वीडियो फ़ाइल नहीं।\n\n" +
            JSON.stringify(plan, null, 2) +
            "\n\nअगला चरण: इस योजना को किसी चुने हुए वीडियो जनरेशन API से जोड़ना होगा।"
        }]
      };
    }
  );

  return server;
}

app.post("/mcp", async (req, res) => {
  try {
    const server = buildServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID()
    });
    res.on("close", () => {
      transport.close();
      server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error("MCP request error:", error);
    if (!res.headersSent) {
      res.status(500).json({ error: "MCP request failed" });
    }
  }
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  console.log(`JARVIS MCP server listening on port ${port}`);
});

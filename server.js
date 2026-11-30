import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";

const execFileAsync = promisify(execFile);

const app = express();
const port = Number(process.env.PORT || 3000);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.disable("x-powered-by");
app.use(express.json({ limit: "64kb" }));
app.use(express.static(path.join(__dirname, "public")));

const voices = {
  "en-US-GuyNeural": "Male", "en-US-ChristopherNeural": "Male", "en-US-EricNeural": "Male",
  "en-US-AriaNeural": "Female", "en-US-JennyNeural": "Female", "en-US-MichelleNeural": "Female"
};
function safeBaseName(text) {
  return (text.trim().slice(0, 40).replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "flow-audio").toLowerCase();
}
async function makeSpeech({ text, voice, rate, pitch }) {
  if (typeof text !== "string" || !text.trim() || text.length > 5000) throw new Error("Enter text up to 5,000 characters.");
  if (!(voice in voices)) throw new Error("Choose one of the available English voices.");
  if (!Number.isFinite(rate) || rate < 0.5 || rate > 1.5) throw new Error("Choose a speaking speed from 0.5× to 1.5×.");
  if (![-1, 0, 1].includes(pitch)) throw new Error("Choose a supported tone.");
  const dir = await mkdtemp(path.join(os.tmpdir(), "flow-tts-"));
  const mp3 = path.join(dir, "speech.mp3");
  const percent = Math.round((rate - 1) * 100);
  const pitchArg = pitch === 0 ? "+0Hz" : `${pitch > 0 ? "+" : ""}${pitch * 15}Hz`;
  try {
    await execFileAsync(process.env.PYTHON || "python3", ["-m", "edge_tts", "--text", text.trim(), "--voice", voice, "--rate", `${percent >= 0 ? "+" : ""}${percent}%`, "--pitch", pitchArg, "--write-media", mp3], { timeout: 120000, maxBuffer: 1024 * 1024 });
    return { dir, mp3 };
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    if (error.code === "ENOENT" || /No module named|not found/i.test(error.stderr || "")) throw new Error("Speech setup is missing. Install requirements.txt and restart Flow.");
    throw new Error("Speech generation failed. Check your internet connection and try again.");
  }
}
async function sendGeneratedFile(res, filePath, downloadName, dir, type) {
  try {
    const buffer = await readFile(filePath);
    res.set({ "Content-Type": type, "Content-Disposition": `attachment; filename="${downloadName}"` });
    res.send(buffer);
  } finally { await rm(dir, { recursive: true, force: true }); }
}
app.post("/api/speech", async (req, res) => {
  let generated;
  try {
    generated = await makeSpeech(req.body || {});
    await sendGeneratedFile(res, generated.mp3, `${safeBaseName(req.body.text)}.mp3`, generated.dir, "audio/mpeg");
  } catch (error) {
    if (generated) await rm(generated.dir, { recursive: true, force: true });
    res.status(400).json({ error: error.message || "Could not generate speech." });
  }
});
app.post("/api/video", async (req, res) => {
  let generated;
  try {
    if (typeof req.body?.text !== "string" || req.body.text.length > 500) throw new Error("MP4 text is limited to 500 characters so it stays readable on screen.");
    generated = await makeSpeech(req.body || {});
    const video = path.join(generated.dir, "speech.mp4");
    const textFile = path.join(generated.dir, "caption.txt");
    const lines = [];
    for (const paragraph of req.body.text.trim().split(/\r?\n/)) {
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        if (line && `${line} ${word}`.length > 48) { lines.push(line); line = word; }
        else line = line ? `${line} ${word}` : word;
      }
      if (line) lines.push(line);
    }
    await writeFile(textFile, lines.join("\n"), "utf8");
    await execFileAsync(process.env.FFMPEG || "ffmpeg", ["-y", "-f", "lavfi", "-i", "color=c=0xF7F8F5:s=1280x720:r=30", "-i", generated.mp3, "-vf", `drawtext=textfile='${textFile}':expansion=none:fontcolor=0x202923:fontsize=30:line_spacing=12:x=(w-text_w)/2:y=(h-text_h)/2:box=1:boxcolor=white@0.75:boxborderw=32`, "-c:v", "libx264", "-preset", "ultrafast", "-tune", "stillimage", "-c:a", "aac", "-b:a", "128k", "-shortest", "-pix_fmt", "yuv420p", video], { timeout: 180000, maxBuffer: 1024 * 1024 });
    await sendGeneratedFile(res, video, `${safeBaseName(req.body.text)}.mp4`, generated.dir, "video/mp4");
  } catch (error) {
    if (generated) await rm(generated.dir, { recursive: true, force: true });
    const missing = error.code === "ENOENT" || /No module named|not found/i.test(error.stderr || "");
    const message = missing ? "FFmpeg or speech setup is missing. Install the requirements and FFmpeg, then restart Flow." : error.message?.startsWith("MP4 text is limited") ? error.message : "Video generation failed. Check that FFmpeg supports H.264 and try again.";
    res.status(400).json({ error: message });
  }
});
app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(port, () => {
  console.log(`Flow is running at http://localhost:${port}`);
});

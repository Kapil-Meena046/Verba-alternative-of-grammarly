# Flow — Voice to Text and Text to Speech

Flow is a lightweight voice-to-text workspace with text-to-speech downloads. Speak into the page, edit the transcript, then copy or download it. The speech section can preview voice output and create MP3 files or MP4 videos with a simple background and the text.

## Run locally

Requirements: Node.js 18 or newer, Python 3.10 or newer, and FFmpeg for MP4 downloads.

```bash
npm install
python3 -m pip install -r requirements.txt
# macOS: brew install ffmpeg
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Speech generation uses the community `edge-tts` client to access Microsoft's online Edge speech service. It requires an internet connection and sends the entered text to that service. The service is independent of this project and may change or limit access. MP3 generation requires Python and the package above; MP4 generation also requires FFmpeg with H.264/AAC support.

## Speech input

Flow uses the browser's Web Speech API for dictation. Speech input works best in a current version of Chrome or Edge and requires microphone permission. Browser speech recognition may need an internet connection. If the browser reports a network or microphone issue, you can still type or edit text in the transcript field.

## Project files

- `public/index.html` — responsive interface, speech controls, transcript editor, and text-to-speech downloads
- `server.js` — Express app and audio/video generation endpoints
- `requirements.txt` — Python text-to-speech dependency
- `package.json` — app scripts and Node.js dependencies

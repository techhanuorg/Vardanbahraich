const axios = require('axios');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

let ffmpegPath = null;
try {
  ffmpegPath = require('ffmpeg-static');
} catch (e) {
  ffmpegPath = null;
}

/**
 * Strip leading ID3v2 tag (if present) when concatenating MP3 frames cleanly
 */
function stripId3Header(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 10) return buf;
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
    const tagSize =
      ((buf[6] & 0x7f) << 21) |
      ((buf[7] & 0x7f) << 14) |
      ((buf[8] & 0x7f) << 7) |
      (buf[9] & 0x7f);
    const totalSkip = 10 + tagSize;
    if (totalSkip > 0 && totalSkip < buf.length) {
      return buf.subarray(totalSkip);
    }
  }
  return buf;
}

/**
 * Generate a smooth 64-byte waveform preview so WhatsApp PTT voice bubbles render reliably
 */
function generateWaveform(buffer) {
  const wf = Buffer.alloc(64);
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return wf;
  const step = Math.max(1, Math.floor(buffer.length / 64));
  for (let i = 0; i < 64; i++) {
    const idx = Math.min(buffer.length - 1, i * step);
    const val = Math.abs(buffer[idx] - 128);
    wf[i] = Math.min(100, Math.max(15, Math.round((val / 128) * 100)));
  }
  return wf;
}

class TTSService {
  /**
   * Condense WhatsApp/Rx text into a clear, natural Hindi/Hinglish voice summary (max ~520 chars)
   */
  buildHindiAudioSummary(rawText = '') {
    const cleaned = String(rawText || '')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[*_`~#]/g, ' ')
      .replace(/[📍⏰✅❌🤖📊🏥💊📄⚠️🔴🚨📅🩺👤📞🙏🖼️🎫👨‍⚕️]/g, ' ')
      .replace(/Updates band karne ke liye STOP likhein\.?/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleaned) {
      return 'Namaste, Vardan Hospital Bahraich ki taraf se aapka sandesh prapt hua hai.';
    }
    if (cleaned.length <= 520) return cleaned;
    const cut = cleaned.slice(0, 515);
    const lastSpace = cut.lastIndexOf(' ');
    return `${(lastSpace > 350 ? cut.slice(0, lastSpace) : cut).trim()}.`;
  }

  /**
   * Split text into <= 180-character chunks at word boundaries for TTS synthesis
   */
  splitIntoChunks(text, maxLen = 180) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const chunks = [];
    let current = '';
    for (const w of words) {
      const next = current ? `${current} ${w}` : w;
      if (next.length > maxLen) {
        if (current) chunks.push(current);
        current = w.slice(0, maxLen);
      } else {
        current = next;
      }
    }
    if (current) chunks.push(current);
    return chunks;
  }

  /**
   * Convert MP3 audio buffer to WhatsApp-native OGG Opus (audio/ogg; codecs=opus) when ffmpeg is available
   */
  async convertToOggOpus(inputBuffer, inputExt = 'mp3') {
    const bin = ffmpegPath || 'ffmpeg';
    const tmpDir = os.tmpdir();
    const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const inPath = path.join(tmpDir, `vh_in_${stamp}.${inputExt}`);
    const outPath = path.join(tmpDir, `vh_out_${stamp}.ogg`);

    try {
      fs.writeFileSync(inPath, inputBuffer);
      await new Promise((resolve, reject) => {
        execFile(
          bin,
          [
            '-y',
            '-i', inPath,
            '-c:a', 'libopus',
            '-b:a', '32k',
            '-ar', '48000',
            '-ac', '1',
            '-application', 'voip',
            '-f', 'ogg',
            outPath
          ],
          { timeout: 15000 },
          (err) => (err ? reject(err) : resolve())
        );
      });
      if (fs.existsSync(outPath)) {
        const oggBuf = fs.readFileSync(outPath);
        if (oggBuf.length > 100 && oggBuf.subarray(0, 4).toString('ascii') === 'OggS') {
          return {
            success: true,
            buffer: oggBuf,
            mimeType: 'audio/ogg; codecs=opus',
            isOggOpus: true
          };
        }
      }
    } catch (e) {
      // Fallback cleanly to MP3 if ffmpeg binary unavailable or conversion failed
    } finally {
      for (const f of [inPath, outPath]) {
        if (fs.existsSync(f)) {
          try { fs.unlinkSync(f); } catch (e) {}
        }
      }
    }
    return { success: false };
  }

  /**
   * Synthesize Hindi voice note buffer (converts cleanly to OGG Opus for WhatsApp PTT when ffmpeg is available)
   */
  async synthesizeHindiMp3(rawText) {
    const summaryText = this.buildHindiAudioSummary(rawText);
    const chunks = this.splitIntoChunks(summaryText, 180);
    if (chunks.length === 0) {
      return { success: false, error: 'Empty text for voice synthesis' };
    }

    try {
      const buffers = [];
      for (let i = 0; i < chunks.length; i++) {
        const chunkText = chunks[i];
        const customUrl = process.env.TTS_ENDPOINT;
        const url = customUrl
          ? `${customUrl}?lang=hi&q=${encodeURIComponent(chunkText)}`
          : `https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=hi&client=tw-ob&q=${encodeURIComponent(chunkText)}`;

        let chunkBuf = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const res = await axios.get(url, {
              responseType: 'arraybuffer',
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
              },
              timeout: 10000
            });
            if (res.data && res.data.byteLength > 0) {
              chunkBuf = Buffer.from(res.data);
              break;
            }
          } catch (retryErr) {
            if (attempt === 1) throw retryErr;
          }
        }

        if (chunkBuf) {
          buffers.push(i === 0 ? chunkBuf : stripId3Header(chunkBuf));
        }
      }

      if (buffers.length === 0) {
        return { success: false, error: 'TTS returned empty audio' };
      }

      const mp3Buffer = Buffer.concat(buffers);
      const wordCount = summaryText.split(/\s+/).filter(Boolean).length;
      const estSeconds = Math.max(2, Math.min(90, Math.round(wordCount / 2.2)));

      // Transcode to true WhatsApp OGG/Opus PTT when ffmpeg-static / ffmpeg is available
      const oggConverted = await this.convertToOggOpus(mp3Buffer, 'mp3');
      if (oggConverted.success && oggConverted.buffer) {
        return {
          success: true,
          buffer: oggConverted.buffer,
          mimeType: oggConverted.mimeType,
          isOggOpus: true,
          seconds: estSeconds,
          waveform: generateWaveform(oggConverted.buffer),
          summaryText
        };
      }

      return {
        success: true,
        buffer: mp3Buffer,
        mimeType: 'audio/mpeg',
        isOggOpus: false,
        seconds: estSeconds,
        summaryText
      };
    } catch (err) {
      console.warn('[TTSService Warning]', err.message);
      return { success: false, error: err.message, summaryText };
    }
  }
}

module.exports = new TTSService();
module.exports.stripId3Header = stripId3Header;

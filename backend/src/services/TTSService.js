const axios = require('axios');

class TTSService {
  /**
   * Condense WhatsApp/Rx text into a clear, natural Hindi/Hinglish voice summary (max ~360 chars)
   */
  buildHindiAudioSummary(rawText = '') {
    const cleaned = String(rawText || '')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[*_`~#]/g, ' ')
      .replace(/[📍⏰✅❌🤖📊🏥💊📄⚠️🔴🚨📅🩺👤📞🙏]/g, ' ')
      .replace(/Updates band karne ke liye STOP likhein\.?/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleaned) {
      return 'Namaste, Vardan Hospital Bahraich ki taraf se aapka sandesh prapt hua hai.';
    }
    return cleaned.length > 360 ? `${cleaned.slice(0, 355)}...` : cleaned;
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
   * Synthesize Hindi voice note MP3 buffer (zero API key required; optional custom TTS_ENDPOINT supported)
   */
  async synthesizeHindiMp3(rawText) {
    const summaryText = this.buildHindiAudioSummary(rawText);
    const chunks = this.splitIntoChunks(summaryText, 180);
    if (chunks.length === 0) {
      return { success: false, error: 'Empty text for voice synthesis' };
    }

    try {
      const buffers = [];
      for (const chunkText of chunks) {
        const customUrl = process.env.TTS_ENDPOINT;
        const url = customUrl
          ? `${customUrl}?lang=hi&q=${encodeURIComponent(chunkText)}`
          : `https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=hi&client=tw-ob&q=${encodeURIComponent(chunkText)}`;

        const res = await axios.get(url, {
          responseType: 'arraybuffer',
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          },
          timeout: 8000
        });
        if (res.data && res.data.byteLength > 0) {
          buffers.push(Buffer.from(res.data));
        }
      }

      if (buffers.length === 0) {
        return { success: false, error: 'TTS returned empty audio' };
      }

      return {
        success: true,
        buffer: Buffer.concat(buffers),
        mimeType: 'audio/mpeg',
        summaryText
      };
    } catch (err) {
      console.warn('[TTSService Warning]', err.message);
      return { success: false, error: err.message, summaryText };
    }
  }
}

module.exports = new TTSService();

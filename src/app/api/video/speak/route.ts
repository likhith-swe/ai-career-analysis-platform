import { NextResponse } from "next/server";
import { requireApiAuth, UnauthorizedError } from "@/lib/auth";

export const runtime = "nodejs";
export const maxDuration = 30;

function wrapPcmAsWav(pcm: Buffer, sampleRate = 24000, channels = 1, bitsPerSample = 16): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}

const GEMINI_VOICES: Record<string, string> = { meera: "Kore", arjun: "Charon" };

export async function POST(request: Request) {
  try {
    await requireApiAuth();
    const body = (await request.json()) as { text?: string; voice?: string };
    const text = (body.text ?? "").trim().slice(0, 1000);
    if (!text) {
      return NextResponse.json({ error: "Text is required for voice synthesis." }, { status: 400 });
    }
    const voice = body.voice === "arjun" ? "arjun" : "meera";

    const elevenLabsKey = process.env.ELEVENLABS_API_KEY;
    if (elevenLabsKey) {
      const voiceId = (voice === "arjun" ? process.env.ELEVENLABS_VOICE_ID_MALE : process.env.ELEVENLABS_VOICE_ID) ?? process.env.ELEVENLABS_VOICE_ID ?? "21m00Tcm4TlvDq8ikWAM";
      const elevenRes = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
        method: "POST",
        headers: {
          "xi-api-key": elevenLabsKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_multilingual_v2",
        }),
      });
      if (elevenRes.ok) {
        const audioBuffer = Buffer.from(await elevenRes.arrayBuffer());
        return new NextResponse(audioBuffer, {
          status: 200,
          headers: {
            "Content-Type": "audio/mpeg",
            "X-Voice-Provider": "elevenlabs",
            "Cache-Control": "no-store",
          },
        });
      }
    }

    const geminiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;
    if (geminiKey) {
      const geminiRes = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent", {
        method: "POST",
        headers: {
          "x-goog-api-key": geminiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `Say this warmly and clearly, like a friendly professional interviewer on a video call: ${text}` }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: GEMINI_VOICES[voice] },
              },
            },
          },
        }),
      });

      if (geminiRes.ok) {
        const payload = (await geminiRes.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> } }>;
        };
        const inline = payload.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (inline?.data) {
          const rawAudio = Buffer.from(inline.data, "base64");
          const wav = wrapPcmAsWav(rawAudio, 24000, 1, 16);
          return new NextResponse(new Uint8Array(wav), {
            status: 200,
            headers: {
              "Content-Type": "audio/wav",
              "X-Voice-Provider": "gemini-tts",
              "Cache-Control": "no-store",
            },
          });
        }
      }
    }

    return NextResponse.json({ fallback: "browser-speech" }, { status: 503 });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return NextResponse.json(
      { fallback: "browser-speech", error: error instanceof Error ? error.message : "Voice synthesis failed." },
      { status: 503 },
    );
  }
}

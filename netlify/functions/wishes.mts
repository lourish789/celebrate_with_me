import type { Config } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { getStore } from "@netlify/blobs";

const db = getDatabase();

interface WishPayload {
  viewerName?: string;
  relationship?: string;
  wishText?: string;
  stamps?: string[];
  threeWords?: string[];
  pledgedMoney?: boolean;
  voiceNoteBase64?: string;
  voiceNoteMime?: string;
}

function isAuthorizedAdmin(req: Request): boolean {
  const expectedKey = Netlify.env.get("WISH_VAULT_KEY");
  if (!expectedKey) return false;
  const authHeader = req.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return false;
  const provided = authHeader.slice(7).trim();
  return provided.length > 0 && provided === expectedKey;
}

export default async (req: Request) => {
  try {
    const url = new URL(req.url);

    // PRIVATE: Stream a specific voice note OR list all wishes
    if (req.method === "GET") {
      if (!isAuthorizedAdmin(req)) {
        return Response.json(
          { error: "Unauthorized. Valid admin passcode required." },
          { status: 401 }
        );
      }

      const voiceKey = url.searchParams.get("voiceKey");
      if (voiceKey) {
        const safeKey = voiceKey.replace(/[^a-zA-Z0-9._-]/g, "");
        if (!safeKey) {
          return Response.json({ error: "Invalid voiceKey." }, { status: 400 });
        }
        const store = getStore("voice-notes");
        const entry = await store.getWithMetadata(safeKey, { type: "arrayBuffer" });
        if (entry === null) {
          return Response.json({ error: "Voice note not found." }, { status: 404 });
        }
        const mime =
          (entry.metadata && typeof entry.metadata.mime === "string" && entry.metadata.mime) ||
          "audio/webm";
        return new Response(entry.data as ArrayBuffer, {
          status: 200,
          headers: {
            "content-type": mime,
            "cache-control": "private, max-age=3600",
          },
        });
      }

      const rows = await db.sql`
        SELECT
          id,
          viewer_name,
          relationship,
          wish_text,
          stamps,
          three_words,
          pledged_money,
          voice_note_key,
          voice_note_mime,
          created_at
        FROM wishes
        ORDER BY created_at DESC, id DESC
      `;
      return Response.json({ wishes: rows, count: rows.length });
    }

    // PRIVATE: Delete a wish (and its voice note blob if present)
    if (req.method === "DELETE") {
      if (!isAuthorizedAdmin(req)) {
        return Response.json(
          { error: "Unauthorized. Valid admin passcode required." },
          { status: 401 }
        );
      }

      const id = Number(url.searchParams.get("id"));
      if (!Number.isInteger(id) || id <= 0) {
        return Response.json({ error: "Valid wish id required." }, { status: 400 });
      }

      const [existing] = await db.sql`
        SELECT voice_note_key FROM wishes WHERE id = ${id}
      `;
      if (existing && existing.voice_note_key) {
        try {
          await getStore("voice-notes").delete(String(existing.voice_note_key));
        } catch (blobErr) {
          console.warn("Could not delete voice blob:", blobErr);
        }
      }

      await db.sql`DELETE FROM wishes WHERE id = ${id}`;
      return Response.json({ deleted: true, id });
    }

    // PUBLIC: Submit a birthday wish (up to 2000 chars) + optional voice note
    if (req.method === "POST") {
      const body = (await req.json()) as WishPayload;
      const viewerName = String(body.viewerName ?? "").trim().slice(0, 60);
      const rawWish = String(body.wishText ?? "").trim().slice(0, 2000);
      const relationship = String(body.relationship ?? "").trim().slice(0, 40);
      const stamps = Array.isArray(body.stamps)
        ? body.stamps.map((s) => String(s).trim().slice(0, 40)).filter(Boolean).slice(0, 8)
        : [];
      const threeWords = Array.isArray(body.threeWords)
        ? body.threeWords.map((w) => String(w).trim().slice(0, 30)).filter(Boolean).slice(0, 3)
        : [];
      const pledgedMoney = body.pledgedMoney !== false;

      let voiceNoteKey = "";
      let voiceNoteMime = "";

      if (typeof body.voiceNoteBase64 === "string" && body.voiceNoteBase64.length > 0) {
        const cleaned = body.voiceNoteBase64.includes(",")
          ? body.voiceNoteBase64.split(",")[1]
          : body.voiceNoteBase64;
        const buffer = Buffer.from(cleaned, "base64");
        // Cap at 4 MB to stay safely within serverless payload limits
        if (buffer.byteLength > 0 && buffer.byteLength <= 4 * 1024 * 1024) {
          voiceNoteMime = String(body.voiceNoteMime ?? "audio/webm").slice(0, 60);
          const ext = voiceNoteMime.includes("mp4")
            ? "m4a"
            : voiceNoteMime.includes("ogg")
            ? "ogg"
            : "webm";
          voiceNoteKey = `vn-${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${ext}`;
          const store = getStore("voice-notes");
          await store.set(voiceNoteKey, buffer, {
            metadata: { mime: voiceNoteMime, viewerName },
          });
        }
      }

      const wishText = rawWish || (voiceNoteKey ? "[Voice note recorded]" : "");

      if (!viewerName || !wishText) {
        return Response.json(
          { error: "viewerName and either a written wish or voice note are required." },
          { status: 400 }
        );
      }

      const [created] = await db.sql`
        INSERT INTO wishes (
          viewer_name,
          relationship,
          wish_text,
          stamps,
          three_words,
          pledged_money,
          voice_note_key,
          voice_note_mime
        )
        VALUES (
          ${viewerName},
          ${relationship},
          ${wishText},
          ${JSON.stringify(stamps)}::jsonb,
          ${JSON.stringify(threeWords)}::jsonb,
          ${pledgedMoney},
          ${voiceNoteKey},
          ${voiceNoteMime}
        )
        RETURNING id, created_at
      `;

      return Response.json(
        { saved: true, id: created.id, hasVoiceNote: Boolean(voiceNoteKey) },
        { status: 201 }
      );
    }

    return Response.json({ error: "Method not allowed" }, { status: 405 });
  } catch (err) {
    console.error("Wishes API error:", err);
    return Response.json(
      { error: "Something went wrong talking to the wish database." },
      { status: 500 }
    );
  }
};

export const config: Config = {
  path: "/api/wishes",
};

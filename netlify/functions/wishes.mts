import type { Config } from "@netlify/functions";
import { getDatabase } from "@netlify/database";

const db = getDatabase();

interface WishPayload {
  viewerName?: string;
  relationship?: string;
  wishText?: string;
  stamps?: string[];
  threeWords?: string[];
  pledgedMoney?: boolean;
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
    // PRIVATE: Only Flourish (with valid WISH_VAULT_KEY) can read all wishes
    if (req.method === "GET") {
      if (!isAuthorizedAdmin(req)) {
        return Response.json(
          { error: "Unauthorized. Valid admin passcode required." },
          { status: 401 }
        );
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
          created_at
        FROM wishes
        ORDER BY created_at DESC, id DESC
      `;
      return Response.json({ wishes: rows, count: rows.length });
    }

    // PRIVATE: Allow Flourish to delete a specific wish by ?id=
    if (req.method === "DELETE") {
      if (!isAuthorizedAdmin(req)) {
        return Response.json(
          { error: "Unauthorized. Valid admin passcode required." },
          { status: 401 }
        );
      }

      const url = new URL(req.url);
      const id = Number(url.searchParams.get("id"));
      if (!Number.isInteger(id) || id <= 0) {
        return Response.json({ error: "Valid wish id required." }, { status: 400 });
      }

      await db.sql`DELETE FROM wishes WHERE id = ${id}`;
      return Response.json({ deleted: true, id });
    }

    // PUBLIC: Friends submit their birthday wish (returns only confirmation, never other wishes)
    if (req.method === "POST") {
      const body = (await req.json()) as WishPayload;
      const viewerName = String(body.viewerName ?? "").trim().slice(0, 60);
      const relationship = String(body.relationship ?? "").trim().slice(0, 40);
      const wishText = String(body.wishText ?? "").trim().slice(0, 500);
      const stamps = Array.isArray(body.stamps)
        ? body.stamps.map((s) => String(s).trim().slice(0, 40)).filter(Boolean).slice(0, 8)
        : [];
      const threeWords = Array.isArray(body.threeWords)
        ? body.threeWords.map((w) => String(w).trim().slice(0, 30)).filter(Boolean).slice(0, 3)
        : [];
      const pledgedMoney = body.pledgedMoney !== false;

      if (!viewerName || !wishText) {
        return Response.json(
          { error: "viewerName and wishText are required." },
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
          pledged_money
        )
        VALUES (
          ${viewerName},
          ${relationship},
          ${wishText},
          ${JSON.stringify(stamps)}::jsonb,
          ${JSON.stringify(threeWords)}::jsonb,
          ${pledgedMoney}
        )
        RETURNING id, created_at
      `;

      return Response.json({ saved: true, id: created.id }, { status: 201 });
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

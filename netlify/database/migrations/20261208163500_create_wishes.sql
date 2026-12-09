CREATE TABLE IF NOT EXISTS wishes (
  id SERIAL PRIMARY KEY,
  viewer_name TEXT NOT NULL,
  relationship TEXT NOT NULL DEFAULT '',
  wish_text TEXT NOT NULL,
  stamps JSONB NOT NULL DEFAULT '[]'::jsonb,
  three_words JSONB NOT NULL DEFAULT '[]'::jsonb,
  pledged_money BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

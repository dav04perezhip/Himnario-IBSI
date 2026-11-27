-- Categorías de alabanzas (Santa Cena, Adoración, ...).
-- Una alabanza entra sola en una categoría si su título o su letra tiene alguna de las palabras clave.
-- Además se pueden agregar alabanzas a mano (include) o sacar las que no corresponden (exclude).
-- Se ejecuta una sola vez:  npx wrangler d1 execute himnario-ibsi --remote --file=categories.sql
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  keywords TEXT NOT NULL DEFAULT '',
  include_numbers TEXT NOT NULL DEFAULT '[]',
  exclude_numbers TEXT NOT NULL DEFAULT '[]',
  sort INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

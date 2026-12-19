-- Alabanzas que la gente manda desde la app o la web para que el encargado las agregue al himnario.
-- Se puede ejecutar las veces que haga falta: NO borra nada.
--   npx wrangler d1 execute himnario-ibsi --remote --file suggestions.sql
CREATE TABLE IF NOT EXISTS suggestions (
  id          TEXT    PRIMARY KEY,
  title       TEXT    NOT NULL,
  artist      TEXT    NOT NULL DEFAULT '',
  key         TEXT    NOT NULL DEFAULT 'C',
  flats       INTEGER NOT NULL DEFAULT 0,
  cho         TEXT    NOT NULL,
  from_name   TEXT    NOT NULL DEFAULT '',
  note        TEXT    NOT NULL DEFAULT '',
  created_at  INTEGER NOT NULL
);

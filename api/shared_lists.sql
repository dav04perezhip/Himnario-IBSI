-- Listados compartidos por WhatsApp: el enlace lleva solo un código corto (#l=CODIGO)
-- y aquí se guarda el listado. Se puede ejecutar las veces que haga falta: NO borra nada.
--   npx wrangler d1 execute himnario-ibsi --remote --file shared_lists.sql
CREATE TABLE IF NOT EXISTS shared_lists (
  code        TEXT    PRIMARY KEY,
  data        TEXT    NOT NULL,
  created_at  INTEGER NOT NULL
);

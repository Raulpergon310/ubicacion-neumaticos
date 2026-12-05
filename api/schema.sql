-- Estado del almacén compartido entre móviles y PC (una sola fila).
-- `version` sube en cada guardado para detectar que otro dispositivo guardó antes.
CREATE TABLE IF NOT EXISTS estado (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL,
  datos TEXT NOT NULL,
  actualizado TEXT NOT NULL
);

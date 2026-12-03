-- Archivio: quanti mercatini sono stati fatti nell'anno prima dell'app (Step 26). null = non noto.
ALTER TABLE archive_totals ADD COLUMN events_count INTEGER CHECK (events_count >= 0);

-- Step 52: data dei mercatini d'archivio (dal calendario eventi del sito, confermate da Andrea).
-- Più giorni: date = primo giorno, end_date = ultimo. Senza data (2024): resta solo l'anno.
ALTER TABLE archive_markets ADD COLUMN date TEXT;
ALTER TABLE archive_markets ADD COLUMN end_date TEXT;

UPDATE archive_markets SET date = '2025-04-27' WHERE year = 2025 AND name = 'Robette Market x Fotografia Europea';
UPDATE archive_markets SET date = '2025-05-11' WHERE year = 2025 AND name = 'Corte Donda';
UPDATE archive_markets SET date = '2025-05-18' WHERE year = 2025 AND name = 'Comepiaceame';
UPDATE archive_markets SET date = '2025-06-01' WHERE year = 2025 AND name = 'bazArt';
UPDATE archive_markets SET date = '2025-09-27', end_date = '2025-09-28' WHERE year = 2025 AND name = 'Piante e Animali Perduti';
UPDATE archive_markets SET date = '2025-10-19' WHERE year = 2025 AND name = 'Beauty Garden';
UPDATE archive_markets SET date = '2025-12-07', end_date = '2025-12-08' WHERE year = 2025 AND name = 'Il Regalo di Natale';
UPDATE archive_markets SET date = '2025-12-13' WHERE year = 2025 AND name = 'Style & Shine Party – Room 401';
UPDATE archive_markets SET date = '2025-12-14' WHERE year = 2025 AND name = 'bazArt Christmas';
UPDATE archive_markets SET date = '2026-04-12' WHERE year = 2026 AND name = 'bazArt Santa Maria';
UPDATE archive_markets SET date = '2026-04-26' WHERE year = 2026 AND name = 'Robette Villa d''Este';
UPDATE archive_markets SET date = '2026-05-24' WHERE year = 2026 AND name = 'Comepiaceame';
-- "Cobue" era Cantina di Idee all'Azienda Agricola Cobue
UPDATE archive_markets SET date = '2026-06-07', name = 'Cobue – Cantina di Idee' WHERE year = 2026 AND name = 'Cobue';
UPDATE archive_markets SET date = '2026-07-04' WHERE year = 2026 AND name = 'The Sound of Loppo';
UPDATE archive_markets SET date = '2026-09-26', end_date = '2026-09-27' WHERE year = 2026 AND name = 'Piante e Animali Perduti';
UPDATE archive_markets SET date = '2026-11-15' WHERE year = 2026 AND name = 'Kavoli a merenda – Corte Mainolda';
UPDATE archive_markets SET date = '2026-11-22' WHERE year = 2026 AND name = 'Cobue – Arte dell''Abitare';

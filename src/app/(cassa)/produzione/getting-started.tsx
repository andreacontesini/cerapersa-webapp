/** Guida al primo utilizzo: compare finché tutte le giacenze sono a zero. */
export function GettingStarted() {
  return (
    <section
      aria-label="Come si usa"
      className="flex flex-col gap-2 rounded-lg border border-linea bg-crema/60 p-4 text-sm"
    >
      <p className="font-semibold">Come si usa</p>
      <ol className="flex list-decimal flex-col gap-1.5 pl-5">
        <li>
          <strong>Scrivi le giacenze</strong> in fondo, in Giacenze: conta quello che hai e scrivi
          il numero nel campo di ogni materia prima. Si salva da solo.
        </li>
        <li>
          <strong>Ogni volta che produci</strong>, premi &ldquo;Ho prodotto…&rdquo;: le materie
          prime usate si tolgono da sole.
        </li>
        <li>
          <strong>Prima di ordinare</strong>, scrivi in &ldquo;Da ordinare&rdquo; quanti pezzi vuoi
          fare: ti dice cosa comprare, in confezioni, per fornitore.
        </li>
      </ol>
    </section>
  );
}

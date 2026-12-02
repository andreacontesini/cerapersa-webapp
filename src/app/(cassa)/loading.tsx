/** Mostrata subito al cambio di pagina, mentre i dati arrivano. */
export default function Loading() {
  return (
    <div
      aria-busy="true"
      data-boot-wait
      aria-label="Caricamento"
      className="flex max-w-3xl animate-pulse flex-col gap-4"
    >
      <div className="h-6 w-56 rounded-md bg-black/[0.06]" />
      <div className="h-4 w-96 max-w-full rounded-md bg-black/[0.045]" />
      <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-32 rounded-lg bg-black/[0.04]" />
        ))}
      </div>
    </div>
  );
}

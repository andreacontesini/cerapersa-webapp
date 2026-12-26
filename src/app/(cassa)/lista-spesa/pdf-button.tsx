"use client";

import { FileDown } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ShoppingPdfData } from "@/lib/shopping-pdf-data";
import { cn } from "@/lib/utils";

/**
 * Scarica la lista della spesa in PDF (Step 55): il file si crea nel browser (pdf-lib caricato solo
 * al clic). Sul telefono si apre la condivisione (Salva su File, WhatsApp…), altrimenti si scarica.
 */
export function PdfButton({
  data,
  label = "Scarica PDF",
  className,
}: {
  data: ShoppingPdfData;
  label?: string;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const { renderShoppingPdf } = await import("@/lib/shopping-pdf");
      const bytes = await renderShoppingPdf(data);
      const name = `Lista-della-spesa-${data.isoDate}.pdf`;
      const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
      const file = new File([blob], name, { type: "application/pdf" });
      const phone = window.matchMedia("(pointer: coarse)").matches;
      if (phone && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: "Lista della spesa" });
          return;
        } catch (e) {
          if (e instanceof DOMException && e.name === "AbortError") return;
          // condivisione non riuscita: si scarica il file
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      toast.error("Non sono riuscito a creare il PDF. Riprova.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      variant="outline"
      className={cn("max-sm:h-11", className)}
      disabled={busy}
      onClick={download}
    >
      <FileDown aria-hidden />
      {busy ? "Preparo il PDF…" : label}
    </Button>
  );
}

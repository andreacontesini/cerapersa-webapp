import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Segnaposto per le sezioni non ancora sviluppate. */
export function ComingSoon({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex max-w-xl flex-col gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-muted-foreground">{text}</p>
      <div className="pt-2">
        <Button variant="outline" render={<Link href="/stile" />} nativeButton={false}>
          Vedi lo stile della cassa
        </Button>
      </div>
    </div>
  );
}

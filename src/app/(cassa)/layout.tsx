import { AppShell } from "@/components/layout/app-shell";

export default function CassaLayout({ children }: LayoutProps<"/">) {
  return <AppShell>{children}</AppShell>;
}

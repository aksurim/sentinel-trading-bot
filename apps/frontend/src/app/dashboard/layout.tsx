export const dynamic = 'force-dynamic';

import { Toaster } from 'sonner';
import { DashboardLayout } from '@/components/layout/DashboardLayout';

export default function DashboardPageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <DashboardLayout>{children}</DashboardLayout>
      <Toaster richColors position="top-right" />
    </>
  );
}


import { database } from "@/lib/database";
import { cmsGeneration } from "@/lib/cms-state";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { HttpError } from "@/lib/security";
import { repository } from "@/lib/repository";
import { AdminCMS } from "@/components/admin-cms";
import type { Work, Achievement } from "@/lib/types";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Admin CMS",
  robots: { index: false, follow: false },
};
export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ bagian?: string }>;
}) {
  let user;
  try {
    user = await requireAdmin();
  } catch (e) {
    if (e instanceof HttpError && e.status === 401) redirect("/admin/login");
    throw e;
  }
  const initialSection = (await searchParams).bagian;
  const snapshot = await database().transaction(async tx => {
    const repo = repository(tx);
    return {
      generation: await cmsGeneration(tx),
      settings: await repo.getSettings(),
      works: await repo.listEntries("works") as Work[],
      achievements: await repo.listEntries("achievements") as Achievement[],
      media: await repo.listMedia(),
    };
  });
  return <AdminCMS initialSection={initialSection} user={user} {...snapshot} />;
}

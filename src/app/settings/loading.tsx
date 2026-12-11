import { ListSkeleton } from "@/components/skeletons/alumni";
import { getServerTranslations } from "@/lib/i18n-server";

export default async function Loading() {
  const { t } = await getServerTranslations();
  return <ListSkeleton label={t.common.loading} rows={4} />;
}

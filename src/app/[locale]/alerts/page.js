import { tServer, buildNextMetadata } from '../../../utils/seo.js';
import { getServerAlertsData } from '../../../utils/serverData.js';
import AlertsView from '../../../views/AlertsView.jsx';

export async function generateMetadata({ params }) {
  const { locale } = await params;
  return buildNextMetadata({
    title: `${tServer(locale, 'alertsTitle')} | Best Clothing Deals`,
    description: tServer(locale, 'alertsSubtitle'),
    path: `/${locale}/alerts`,
    locale,
    noindex: true,
  });
}

export default async function AlertsPage() {
  const data = getServerAlertsData();
  return <AlertsView initialData={data} />;
}

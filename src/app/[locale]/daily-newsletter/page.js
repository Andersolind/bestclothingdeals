import { tServer, buildNextMetadata } from '../../../utils/seo.js';
import { getServerNewsletterData } from '../../../utils/serverData.js';
import MailingListView from '../../../views/MailingListView.jsx';

export async function generateMetadata({ params, searchParams }) {
  const { locale } = await params;
  const sp = (await searchParams) || {};
  return buildNextMetadata({
    title: `${tServer(locale, 'mailingTitle')} | Best Clothing Deals`,
    description: tServer(locale, 'mailingLead'),
    path: `/${locale}/daily-newsletter`,
    canonicalPath: `/${locale}/daily-newsletter`,
    locale,
    noindex: Boolean(sp.token || sp.unsubscribe),
  });
}

export default async function DailyNewsletterPage({ params }) {
  const { locale } = await params;
  const initialData = getServerNewsletterData(locale);
  return <MailingListView initialData={initialData} />;
}

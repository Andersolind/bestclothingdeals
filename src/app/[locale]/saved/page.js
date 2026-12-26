import { tServer, buildNextMetadata } from '../../../utils/seo.js';
import { getServerSavedData } from '../../../utils/serverData.js';
import SavedView from '../../../views/SavedView.jsx';

export async function generateMetadata({ params }) {
  const { locale } = await params;
  return buildNextMetadata({
    title: `${tServer(locale, 'savedTitle')} | Best Clothing Deals`,
    description: tServer(locale, 'savedEmpty'),
    path: `/${locale}/saved`,
    locale,
    noindex: true,
  });
}

export default async function SavedPage() {
  const saved = getServerSavedData();
  return <SavedView initialSaved={saved} />;
}

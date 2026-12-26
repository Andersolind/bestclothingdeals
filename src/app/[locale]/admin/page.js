import { tServer, buildNextMetadata } from '../../../utils/seo.js';
import AdminView from '../../../views/AdminView.jsx';

export async function generateMetadata({ params }) {
  const { locale } = await params;
  return buildNextMetadata({
    title: `${tServer(locale, 'adminTitle')} | Best Clothing Deals`,
    description: tServer(locale, 'adminTitle'),
    path: `/${locale}/admin`,
    locale,
    noindex: true,
  });
}

export default function AdminPage() {
  return <AdminView />;
}

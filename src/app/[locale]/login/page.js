import { tServer, buildNextMetadata } from '../../../utils/seo.js';
import AuthView from '../../../views/AuthView.jsx';

export async function generateMetadata({ params }) {
  const { locale } = await params;
  return buildNextMetadata({
    title: `${tServer(locale, 'authSignInTitle')} | Best Clothing Deals`,
    description: tServer(locale, 'authPortalSub'),
    path: `/${locale}/login`,
    canonicalPath: `/${locale}/signin`,
    locale,
    noindex: true,
  });
}

export default function LoginAliasPage() {
  return <AuthView />;
}

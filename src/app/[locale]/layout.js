import { notFound } from 'next/navigation';
import { isSupportedLocale } from '../../config/markets.js';
import { getServerShellBootstrap } from '../../utils/serverData.js';
import { AppProvider } from '../../context/AppContext.jsx';
import AppShell from '../../components/AppShell.jsx';

export const dynamic = 'force-dynamic';

export default async function LocaleLayout({ params, children }) {
  const { locale: rawLocale } = await params;
  const locale = String(rawLocale || '').toLowerCase();
  if (!isSupportedLocale(locale)) {
    notFound();
  }

  const initialBootstrap = getServerShellBootstrap(locale);

  return (
    <AppProvider locale={locale} initialBootstrap={initialBootstrap}>
      <AppShell>{children}</AppShell>
    </AppProvider>
  );
}

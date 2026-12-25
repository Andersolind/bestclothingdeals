import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router/index.js';
import { useAppStore } from './stores/app.js';
import { initAnalytics } from './utils/analytics.js';
import './styles/design-system.css';

initAnalytics();

const app = createApp(App);
const pinia = createPinia();
app.use(pinia);

const appStore = useAppStore(pinia);
let activeNavToken = null;

function shouldTriggerPageLoad(to, from) {
  if (!from || !from.matched || from.matched.length === 0) return true;
  if (to.path !== from.path) return true;
  if (to.query.q !== from.query.q || to.query.category !== from.query.category) return true;
  return false;
}

function isAllowedWhileSignedOut(to) {
  if (to.name === 'signin') return true;
  if (
    to.name === 'mailing-list' &&
    Boolean(String(to.query?.unsubscribe || to.query?.token || '').trim())
  ) {
    return true;
  }
  return false;
}

router.beforeEach(async (to, from) => {
  if (shouldTriggerPageLoad(to, from)) {
    const isInitial = !from || !from.matched || from.matched.length === 0;
    activeNavToken = appStore.beginPageLoad({ isInitial });
  }

  // Ensure auth session state is known before allowing ANY navigation
  if (!appStore.authLoaded) {
    await appStore.fetchCurrentUser();
  }

  // Strictly block navigation to all routes unless the user is logged in
  if (!appStore.user && !isAllowedWhileSignedOut(to)) {
    const loc = String(to.params?.locale || appStore.locale || 'en-ca').toLowerCase();
    const intended = to.fullPath && to.fullPath !== `/${loc}/signin` ? to.fullPath : '';
    return {
      path: `/${loc}/signin`,
      query: intended ? { redirect: intended } : {},
      replace: true,
    };
  }
});

router.afterEach(() => {
  if (activeNavToken !== null) {
    const token = activeNavToken;
    activeNavToken = null;
    appStore.markNavigationSettled(token);
  }
});

router.onError(() => {
  if (activeNavToken !== null) {
    const token = activeNavToken;
    activeNavToken = null;
    appStore.markNavigationSettled(token);
  }
});

app.use(router);
app.mount('#app');

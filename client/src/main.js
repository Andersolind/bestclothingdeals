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

router.beforeEach((to, from) => {
  if (shouldTriggerPageLoad(to, from)) {
    const isInitial = !from || !from.matched || from.matched.length === 0;
    activeNavToken = appStore.beginPageLoad({ isInitial });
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

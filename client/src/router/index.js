import { createRouter, createWebHistory } from 'vue-router';
import HomeView from '../views/HomeView.vue';
import CatalogView from '../views/CatalogView.vue';
import ProductView from '../views/ProductView.vue';
import BrandsView from '../views/BrandsView.vue';
import ShopsView from '../views/ShopsView.vue';
import AlertsView from '../views/AlertsView.vue';
import CompareView from '../views/CompareView.vue';
import SavedView from '../views/SavedView.vue';
import BuilderView from '../views/BuilderView.vue';
import InfoView from '../views/InfoView.vue';
import AuthView from '../views/AuthView.vue';
import AdminView from '../views/AdminView.vue';
import MailingListView from '../views/MailingListView.vue';

const routes = [
  { path: '/', redirect: '/en-ca' },
  {
    path: '/:locale(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)',
    children: [
      { path: '', name: 'home', component: HomeView },
      { path: 'deals', name: 'deals', component: CatalogView, props: { mode: 'deals' } },
      { path: 'todays-drops', name: 'todays-drops', component: CatalogView, props: { mode: 'todays-drops' } },
      { path: 'search', name: 'search', component: CatalogView, props: { mode: 'search' } },
      { path: 'category/:slug', name: 'category', component: CatalogView, props: { mode: 'category' } },
      { path: 'product/:slug', name: 'product', component: ProductView },
      { path: 'brands', name: 'brands', component: BrandsView },
      { path: 'brands/:slug', name: 'brand-detail', component: CatalogView, props: { mode: 'brand' } },
      { path: 'shops', name: 'shops', component: ShopsView },
      { path: 'shops/:slug', name: 'shop-detail', component: CatalogView, props: { mode: 'shop' } },
      { path: 'alerts', name: 'alerts', component: AlertsView },
      { path: 'compare', name: 'compare', component: CompareView },
      { path: 'saved', name: 'saved', component: SavedView },
      { path: 'signin', name: 'signin', alias: 'login', component: AuthView },
      { path: 'admin', name: 'admin', component: AdminView },
      {
        path: 'mailing-list',
        name: 'mailing-list',
        alias: ['newsletter', 'daily-newsletter'],
        component: MailingListView,
      },
      { path: 'builder', name: 'builder', component: BuilderView },
      { path: 'about', name: 'about', component: InfoView, props: { page: 'about' } },
      { path: 'faq', name: 'faq', component: InfoView, props: { page: 'faq' } },
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: '/en-ca' },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, _from, savedPosition) {
    if (savedPosition) return savedPosition;
    if (to.hash) return { el: to.hash, behavior: 'smooth' };
    return { top: 0 };
  },
});

export default router;

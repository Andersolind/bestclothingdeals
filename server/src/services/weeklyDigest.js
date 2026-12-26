/**
 * Backwards-compatible re-export of the Daily Drops Newsletter service.
 */
export {
  normalizeNewsletterFrequency,
  buildMailingTokens,
  matchDealsForSubscriber,
  buildDailyNewsletterEmail,
  buildWeeklyDigestEmail,
  sendSubscriberDigestEmail,
  runDailyNewsletterBatch,
  runWeeklyDigestBatch,
} from './dailyNewsletter.js';

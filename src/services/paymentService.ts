import { ENV, CONTACT_METHODS } from '../config/env';

/**
 * Unified renewal/upgrade gateway.
 * Currently implements offline "contact admin" flow.
 * To integrate a real payment provider, replace requestSubscriptionUpgrade internals only.
 */
export const paymentService = {
  requestSubscriptionUpgrade(): void {
    const subject = '授權續期申請';
    const primary = CONTACT_METHODS.find(c => c.enabled);

    if (primary) {
      const href = primary.key === 'email'
        ? `mailto:${ENV.supportContact}?subject=${encodeURIComponent(subject)}`
        : primary.href;
      const target = href.startsWith('http') ? '_blank' : '_self';
      window.open(href, target);
    } else {
      window.location.href = `mailto:${ENV.supportContact}?subject=${encodeURIComponent(subject)}`;
    }
  },
};

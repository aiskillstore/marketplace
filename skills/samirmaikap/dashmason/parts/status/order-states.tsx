import { icon } from './shared';
import type { Kind } from './shared';

/** The states of an order, for the drawn designs. Use them as they are, change them, or write your own. */
export const orderStates: { payment: Kind; progress: Kind } = {
  payment: {
    title: 'Payment',
    states: [
      { name: 'Pending', tone: 'now', icon: icon('M12 4a8 8 0 1 0 .01 0M12 7.8v4.6l3 1.9') },
      { name: 'Paid', tone: 'done' },
      { name: 'Failed', tone: 'bad', stopped: true, icon: icon('M6.8 6.8l10.4 10.4M17.2 6.8L6.8 17.2') },
      { name: 'Refunded', tone: 'done', back: true, icon: icon('M4.8 12a7.3 7.3 0 1 1 2.3 5.3M4.6 6.8V12h5.2') },
    ],
  },
  progress: {
    title: 'Fulfilment',
    states: [
      { name: 'Unfulfilled', tone: 'open' },
      { name: 'On hold', tone: 'open', stopped: true },
      { name: 'Packed', tone: 'now' },
      { name: 'Shipped', tone: 'now' },
      { name: 'Delivered', tone: 'done' },
      { name: 'Returned', tone: 'done', back: true },
    ],
  },
};

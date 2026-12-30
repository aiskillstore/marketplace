import { icon } from './shared';
import type { Kind } from './shared';

const dots = icon('M5.4 12a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0M11.4 12a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0M17.4 12a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0');
const refund = icon('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M16 12H8.5M11.5 9l-3 3 3 3');
const goBack = icon('M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6');

/** The states of an order with their signs, for Soft, Sheet and Two-tone. Here a parcel that has left the house is done, and what is on hold is coral. */
export const everydayOrderStates: { payment: Kind; progress: Kind } = {
  payment: {
    title: 'Payment',
    states: [
      { name: 'Pending', tone: 'now', icon: dots },
      { name: 'Paid', tone: 'done' },
      { name: 'Failed', tone: 'bad', icon: icon('M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0') },
      { name: 'Refunded', tone: 'open', back: true, icon: refund },
      { name: 'Partially refunded', tone: 'open', back: true, icon: refund },
    ],
  },
  progress: {
    title: 'Fulfilment',
    states: [
      { name: 'Unfulfilled', tone: 'open', icon: icon('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2') },
      { name: 'On hold', tone: 'bad', stopped: true, icon: icon('M9 6v12M15 6v12') },
      { name: 'Packed', tone: 'now', icon: dots },
      { name: 'Shipped', tone: 'done', icon: icon('M9 6l6 6-6 6') },
      { name: 'Delivered', tone: 'done' },
      { name: 'Returned', tone: 'open', back: true, icon: goBack },
      { name: 'Partially returned', tone: 'open', back: true, icon: goBack },
    ],
  },
};

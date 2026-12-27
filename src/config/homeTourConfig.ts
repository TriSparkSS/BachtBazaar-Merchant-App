export type HomeTourStepId =
  | 'welcome'
  | 'wallet'
  | 'calendar'
  | 'quickActions'
  | 'metrics'
  | 'rewards'
  | 'offers'
  | 'bottomNav'
  | 'finish';

export type HomeTourStepConfig = {
  id: HomeTourStepId;
  title: string;
  description: string;
  icon: string;
  placement: 'center' | 'auto';
};

export const HOME_TOUR_STEPS: HomeTourStepConfig[] = [
  {
    id: 'welcome',
    title: 'Welcome to NearEt Merchant',
    description: 'Let us quickly show you the main tools to run offers, track growth, and manage your store.',
    icon: 'hand-wave',
    placement: 'center',
  },
  {
    id: 'wallet',
    title: 'Bachat Coins',
    description: 'Tap here to open your coin wallet and track rewards.',
    icon: 'circle-multiple',
    placement: 'auto',
  },
  {
    id: 'calendar',
    title: 'Offer Calendar',
    description: 'Pick a date here to publish calendar offers for your store.',
    icon: 'calendar-month-outline',
    placement: 'auto',
  },
  {
    id: 'quickActions',
    title: 'Quick Actions',
    description: 'Use these shortcuts to add offers, products, and banners fast.',
    icon: 'lightning-bolt-outline',
    placement: 'auto',
  },
  {
    id: 'metrics',
    title: 'Store Metrics',
    description: 'Track views, clicks, redeems, and footfall from here.',
    icon: 'chart-line',
    placement: 'auto',
  },
  {
    id: 'rewards',
    title: 'Quests & Goals',
    description: 'Complete admin reward quests here. Customer goals you created are listed in User Goals below.',
    icon: 'trophy-outline',
    placement: 'auto',
  },
  {
    id: 'offers',
    title: 'Active Offers',
    description: 'Your live offers appear here. Swipe to manage them quickly.',
    icon: 'ticket-percent-outline',
    placement: 'auto',
  },
  {
    id: 'bottomNav',
    title: 'Navigation Bar',
    description: 'Switch between Home, Offers, Calendar, Insights, and Profile anytime.',
    icon: 'compass-outline',
    placement: 'auto',
  },
  {
    id: 'finish',
    title: 'You are all set!',
    description: 'Start with a calendar offer or add a product. Your dashboard is ready to use.',
    icon: 'check-decagram',
    placement: 'center',
  },
];


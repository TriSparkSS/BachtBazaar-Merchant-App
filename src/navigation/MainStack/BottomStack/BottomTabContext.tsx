import React, { createContext, useContext, useMemo, useState } from 'react';

export type BottomTabName = 'HomeScreen' | 'BannerScreen' | 'InsightsScreen' | 'ProfileScreen';

type BottomTabContextValue = {
  activeTab: BottomTabName;
  setActiveTab: (tab: BottomTabName) => void;
};

const BottomTabContext = createContext<BottomTabContextValue | null>(null);

export const BottomTabProvider = ({
  children,
  initialTab = 'HomeScreen',
}: {
  children: React.ReactNode;
  initialTab?: BottomTabName;
}) => {
  const [activeTab, setActiveTab] = useState<BottomTabName>(initialTab);
  const value = useMemo(() => ({ activeTab, setActiveTab }), [activeTab]);
  return <BottomTabContext.Provider value={value}>{children}</BottomTabContext.Provider>;
};

export const useBottomTabContext = () => useContext(BottomTabContext);

export const useBottomTabActive = (screenName: BottomTabName) => {
  const context = useBottomTabContext();
  if (!context) return true;
  return context.activeTab === screenName;
};

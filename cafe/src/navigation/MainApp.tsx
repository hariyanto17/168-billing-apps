import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import React from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList, RootTabParamList, UserRole } from '../utils/interface';
import { HomeScreen, ProfileScreen, Waiters } from '../screen/index';
import KdsScreen from '../screen/Kds';
import BottomNavigator from './components/BottomNavigator';

const Tab = createBottomTabNavigator<RootTabParamList>();

type Props = NativeStackScreenProps<RootStackParamList, 'MainApp'>;

const MainApp = ({ route }: Props) => {
  const role: UserRole = (route.params as { role?: UserRole })?.role || 'waiters';

  const getInitialRoute = (userRole: UserRole): keyof RootTabParamList => {
    if (userRole === 'cashier') {
      return 'KdsScreen';
    }
    return 'WaitersScreen';
  };

  const middleScreen = role === 'cashier' ? (
    <Tab.Screen
      key="kds"
      name="KdsScreen"
      component={KdsScreen}
      options={{ title: 'KDS' }}
    />
  ) : (
    <Tab.Screen
      key="waiters"
      name="WaitersScreen"
      component={Waiters}
      options={{ title: 'Waiters' }}
    />
  );

  return (
    <Tab.Navigator
      initialRouteName={getInitialRoute(role)}
      screenOptions={{
        headerShown: false,
      }}
      tabBar={props => <BottomNavigator {...props} />}
    >
      <Tab.Screen
        name="HomeScreen"
        component={HomeScreen}
        options={{ title: 'Home' }}
      />
      {middleScreen}
      <Tab.Screen
        name="ProfileScreen"
        component={ProfileScreen}
        options={{ title: 'Profile' }}
      />
    </Tab.Navigator>
  );
};

export default MainApp;

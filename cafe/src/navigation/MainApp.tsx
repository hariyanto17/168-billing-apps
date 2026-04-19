import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import React from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList, RootTabParamList, UserRole } from '../utils/interface';
import { HomeScreen, KdsScreen, ProfileScreen } from '../screen/index';
import BottomNavigator from './components/BottomNavigator';

const Tab = createBottomTabNavigator<RootTabParamList>();

type Props = NativeStackScreenProps<RootStackParamList, 'MainApp'>;

const MainApp = ({ route }: Props) => {
  const role: UserRole = (route.params as { role?: UserRole })?.role || 'waiters';

  const getInitialRoute = (userRole: UserRole): keyof RootTabParamList => {
    if (userRole === 'cashier') {
      return 'KdsScreen';
    }
    return 'HomeScreen';
  };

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
      <Tab.Screen
        name="KdsScreen"
        component={KdsScreen}
        options={{ title: 'KDS' }}
      />
      <Tab.Screen
        name="ProfileScreen"
        component={ProfileScreen}
        options={{ title: 'Profile' }}
      />
    </Tab.Navigator>
  );
};

export default MainApp;
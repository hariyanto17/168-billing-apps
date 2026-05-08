import { Image, Text, View } from 'react-native';
import React, { useEffect } from 'react';
import { useSelector } from 'react-redux';
import { useNavigation } from '@react-navigation/core';
import { RootState } from '../../store';
import { RootStackNavigationProp } from '../../utils/interface';
import { getStyles } from './styles';
import logo from '../../images/logo.png'

export const Splash = () => {
  const {currentUser} = useSelector((state: RootState) => state.user);
  const settings = useSelector((state: RootState) => state.settings);
  const isDarkMode = settings.colorPreference === 'dark';
  const navigation = useNavigation<RootStackNavigationProp>();

  useEffect(() => {
    const checkAuth = () => {
      if (currentUser) {
        const role = currentUser.role === 'cashierCafe' ? 'cashier' : 'waiters';
        navigation.navigate('MainApp', { role });
      } else {
        navigation.navigate('Login');
      }
    };

    // Delay to show splash
    const timer = setTimeout(checkAuth, 1000);
    return () => clearTimeout(timer);
  }, [currentUser, navigation]);

  const styles = getStyles(isDarkMode, settings.fontSize);

  return (
    <View style={styles.container}>
      <Image source={logo} style={styles.logo} />
    </View>
  );
};

export default Splash;

import Sound from 'react-native-sound';
import { Vibration, Platform, Alert } from 'react-native';

const soundInstance = new Sound('kuku.mp3', Sound.MAIN_BUNDLE, (error) => {
  if (error) {
    console.log('Failed to load sound:', error);
    Alert.alert('Error', `Failed to load sound: ${error.message}`);
  } else {
    console.log('Sound loaded successfully');
  }
});

const orderReadySoundInstance = new Sound('order_ready', Sound.MAIN_BUNDLE, (error) => {
  if (error) {
    console.log('Failed to load order ready sound:', error);
    Alert.alert('Error', `Failed to load order ready sound: ${error.message}`);
  } else {
    console.log('Order ready sound loaded successfully');
  }
});

export const playNewOrderSound = (): void => {
  console.log('Attempting to play new order sound');
  soundInstance.play((success: boolean) => {
    if (!success) {
      console.log('Failed to play new order sound');
      Alert.alert('Error', 'Failed to play new order sound');
    } else {
      console.log('Successfully played new order sound');
    }
  });
};

export const playNewOrderVibration = (): void => {
  const pattern = Platform.OS === 'ios' ? [0, 500, 200, 500] : [0, 500, 200, 500];
  Vibration.vibrate(pattern);
};

export const playOrderReadySound = (): void => {
  orderReadySoundInstance.play((success: boolean) => {
    if (!success) {
    }
  });
};
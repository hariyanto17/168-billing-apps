import { initializeApp } from '@react-native-firebase/app';
import messaging from '@react-native-firebase/messaging';
import { Platform } from 'react-native';

const firebaseConfig = {
  apiKey: 'AIzaSyDXOzc6YB9GphAcOH0z_wxJgJjAlm1ejFg',
  authDomain: 'billiard-c5e18.firebaseapp.com',
  databaseURL: 'https://billiard-c5e18-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'billiard-c5e18',
  storageBucket: 'billiard-c5e18.firebasestorage.app',
  messagingSenderId: '808298042836',
  appId: '1:808298042836:web:574e12d5f7af997b64b241',
  measurementId: 'G-CCT6VTCRM1',
  ...(Platform.OS === 'ios' && {
    iosClientId: 'YOUR_IOS_CLIENT_ID',
    iosBundleId: 'YOUR_IOS_BUNDLE_ID',
  }),
};

export const initializeFirebase = () => {
  try {
    initializeApp(firebaseConfig);
    console.log('Firebase initialized successfully');
  } catch (error) {
    console.error('Firebase initialization error:', error);
  }
};

export const requestNotificationPermission = async (): Promise<boolean> => {
  try {
    const authStatus = await messaging().requestPermission();
    const enabled =
      authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
      authStatus === messaging.AuthorizationStatus.PROVISIONAL;

    if (enabled) {
      console.log('Notification permission granted');
    } else {
      console.log('Notification permission denied');
    }
    return enabled;
  } catch (error) {
    console.error('Permission request error:', error);
    return false;
  }
};

export const getFCMToken = async (): Promise<string | null> => {
  try {
    const fcmToken = await messaging().getToken();
    console.log('FCM Token:', fcmToken);
    return fcmToken;
  } catch (error) {
    console.error('FCM Token retrieval error:', error);
    return null;
  }
};

export const onForegroundMessage = () => {
  return messaging().onMessage(async remoteMessage => {
    console.log('Foreground message received:', remoteMessage);
  });
};

export default messaging;
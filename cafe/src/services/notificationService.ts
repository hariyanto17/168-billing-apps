import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import messaging from '@react-native-firebase/messaging';
import { initializeFirebase, requestNotificationPermission, getFCMToken, onForegroundMessage } from './firebase';

export interface NotificationHandler {
  onTokenRefresh?: (token: string) => void;
  onNotificationReceived?: (message: any) => void;
}

class NotificationService {
  private fcmToken: string | null = null;
  private handlers: NotificationHandler = {};

  initialize(config?: NotificationHandler) {
    this.handlers = config || {};
    initializeFirebase();
  }

  async requestPermission(): Promise<boolean> {
    return requestNotificationPermission();
  }

  async getToken(): Promise<string | null> {
    this.fcmToken = await getFCMToken();
    return this.fcmToken;
  }

  getStoredToken(): string | null {
    return this.fcmToken;
  }

  subscribeToForegroundMessages() {
    return onForegroundMessage();
  }

  async setupBackgroundHandler(
    handler: (message: any) => void
  ): Promise<void> {
    messaging().setBackgroundMessageHandler(async remoteMessage => {
      console.log('Background message received:', remoteMessage);
      handler(remoteMessage);
    });
  }

  async registerDevice(): Promise<string | null> {
    const hasPermission = await this.requestPermission();
    if (!hasPermission) {
      console.log('Notification permission not granted');
      return null;
    }

    const token = await this.getToken();
    return token;
  }
}

export const notificationService = new NotificationService();

export const useNotification = (handlers?: NotificationHandler) => {
  const serviceRef = useRef(notificationService);

  useEffect(() => {
    if (handlers) {
      serviceRef.current.initialize(handlers);
    }
  }, [handlers]);

  useEffect(() => {
    const unsubscribe = serviceRef.current.subscribeToForegroundMessages();
    return () => {
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, []);

  return {
    requestPermission: serviceRef.current.requestPermission.bind(serviceRef.current),
    getToken: serviceRef.current.getToken.bind(serviceRef.current),
    registerDevice: serviceRef.current.registerDevice.bind(serviceRef.current),
  };
};
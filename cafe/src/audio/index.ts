import Sound from 'react-native-sound';

const soundInstance = new Sound('new_order.mp3', Sound.MAIN_BUNDLE, (error) => {
  if (error) {
    console.log('Failed to load sound', error);
  }
});

export const playNewOrderSound = (): void => {
  soundInstance.play((success: boolean) => {
    if (!success) {
      console.log('Sound playback failed');
    }
  });
};
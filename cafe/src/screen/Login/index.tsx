import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import { useLoginMutation } from '../../store/api/auth';
import { getStyles } from './styles';
import { RootStackNavigationProp } from '../../utils/interface';
import { Button, Input } from '../../components';
import { logo } from '../../images';

export const Login = () => {
  const navigation = useNavigation<RootStackNavigationProp>();
  const colorScheme = useColorScheme();
  const isDarkMode = colorScheme === 'dark';

  const fcmToken = ''

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [login, { isLoading: loading, error }] = useLoginMutation();

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('Error', 'Mohon isi semua field');
      return;
    }

    try {
      const response = await login({
        email,
        password,
        fcmToken : fcmToken.length > 0 ? fcmToken : undefined
      }).unwrap();

      Alert.alert('Berhasil', 'Login berhasil');
      const role = response.data.user.role;
      if(role !== 'cashierCafe') {
          Alert.alert('Error', 'Aplikasi ini hanya untuk cafe');
      }else {
        navigation.navigate('MainApp');
      }
    } catch (err) {
      console.error('Login error:', err);
      Alert.alert('Error', 'Email atau password salah');
    }
  };

  const styles = getStyles(isDarkMode);

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.logoContainer}>
      <Image source={logo} style={styles.logo} />
          <Text style={styles.subtitle}>Masuk untuk melanjutkan</Text>
        </View>

        <View style={styles.formContainer}>
          {error && (
            <View style={styles.errorContainer}>
              <Text style={styles.errorText}>
                {typeof error === 'object' && error !== null && 'data' in error
                  ? String(
                      (error as any).data?.message ||
                        'Email atau password salah',
                    )
                  : 'Terjadi kesalahan'}
              </Text>
            </View>
          )}

          <Input
            label="Email"
            placeholder="contoh@email.com"
            value={email}
            onChangeText={setEmail}
            editable={!loading}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Input
            label="Password"
            placeholder="Masukkan password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            editable={!loading}
            autoCapitalize="none"
          />

          <Button
            variant="primary"
            size="lg"
            fullWidth
            onPress={handleLogin}
            loading={loading}
            disabled={loading}
          >
            Masuk
          </Button>

          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Aplikasi ini khusus untuk Kasir dan Dapur
            </Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export default Login;

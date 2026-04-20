import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Text,
  View,
} from 'react-native';
import { useSelector } from 'react-redux';
import { Button, Input } from '../../components';
import { logo } from '../../images';
import { useLoginMutation } from '../../store/api/auth';
import { RootState } from '../../store';
import { RootStackNavigationProp } from '../../utils/interface';
import { getStyles } from './styles';

export const Login = () => {
  const navigation = useNavigation<RootStackNavigationProp>();
  const settings = useSelector((state: RootState) => state.settings);
  const isDarkMode = settings.colorPreference === 'dark';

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
        fcmToken: fcmToken.length > 0 ? fcmToken : 'dummy-token',
      }).unwrap();

      Alert.alert('Berhasil', 'Login berhasil');
      const backendRole = response.data.user.role;
      const role = backendRole === 'cashierCafe' ? 'cashier' : 'waiters';
      console.log('Login successful, navigating to MainApp with role:', role)
      navigation.navigate('MainApp', { role });
    } catch (err) {
      console.error('Login error:', err);
      Alert.alert('Error', 'Email atau password salah');
    }
  };

  const styles = getStyles(isDarkMode, settings.fontSize);

  return (
    <KeyboardAvoidingView style={styles.container}>
      <View
        style={styles.scrollContainer}
      >
        <View style={styles.logoContainer}>
          <Image source={logo} style={styles.logo} />
          <Text style={styles.subtitle}>Masuk untuk melanjutkan</Text>
          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Aplikasi ini khusus untuk Kasir dan Dapur
            </Text>
          </View>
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

          <View style={styles.linkContainer}>
            <Text style={[styles.linkText, isDarkMode && styles.linkTextDark]}>
              Belum punya akun?{' '}
            </Text>
            <Text
              style={styles.linkButton}
              onPress={() => navigation.navigate('Register')}
            >
              Daftar
            </Text>
          </View>

        </View>
      </View>
    </KeyboardAvoidingView>
  );
};

export default Login;

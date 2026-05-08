import { useNavigation } from '@react-navigation/native';
import React, { useState, useEffect } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Text,
  View,
} from 'react-native';
import { useSelector } from 'react-redux';
import { Button, Input, ButtonSelector } from '../../components';
import { logo } from '../../images';
import { useRegisterMutation } from '../../store/api/auth';
import { RootState } from '../../store';
import { RootStackNavigationProp } from '../../utils/interface';
import { getFCMToken } from '../../services/firebase';
import { getStyles } from './styles';

export const Register = () => {
  const navigation = useNavigation<RootStackNavigationProp>();
  const settings = useSelector((state: RootState) => state.settings);
  const isDarkMode = settings.colorPreference === 'dark';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'waitersCafe' | 'cashierCafe'>('cashierCafe');
  const [fcmToken, setFcmToken] = useState('');

  const [register, { isLoading: loading, error }] = useRegisterMutation();

  useEffect(() => {
    const fetchFCMToken = async () => {
      const token = await getFCMToken();
      if (token) {
        setFcmToken(token);
      }
    };
    fetchFCMToken();
  }, []);

  const handleRegister = async () => {
    if (!name || !email || !password || !fcmToken) {
      Alert.alert('Error', 'Mohon isi semua field yang wajib');
      return;
    }

    try {
      await register({
        name,
        email,
        password,
        role,
        fcmToken,
        isActive: false,
      }).unwrap();

      Alert.alert('Berhasil', 'Pendaftaran berhasil. Silakan login.');
      navigation.navigate('Login');
    } catch (err) {
      const errorMessage = typeof err === 'object' && err !== null && 'data' in err
        ? String((err as any).data?.message || 'Pendaftaran gagal')
        : 'Terjadi kesalahan';
      console.error('Register error:', err);
      Alert.alert('Error', errorMessage);
    }
  };

  const roleOptions = [
    { value: 'waitersCafe', label: 'Waiter Cafe' },
    { value: 'cashierCafe', label: 'Kasir Cafe' },
  ];

  const styles = getStyles(isDarkMode, settings.fontSize);

  return (
    <KeyboardAvoidingView style={styles.container}>
      <View style={styles.scrollContainer}>
        <View style={styles.logoContainer}>
          <Image source={logo} style={styles.logo} />
          <Text style={styles.subtitle}>Buat akun baru</Text>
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
                    'Pendaftaran gagal',
                  )
                  : 'Terjadi kesalahan'}
              </Text>
            </View>
          )}

          <Input
            label="Nama Lengkap"
            placeholder="Masukkan nama lengkap"
            value={name}
            onChangeText={setName}
            editable={!loading}
            autoCapitalize="words"
          />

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
            placeholder="Minimal 6 karakter"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            editable={!loading}
            autoCapitalize="none"
          />

          <View style={styles.selectorContainer}>
            <Text style={[styles.label, isDarkMode && styles.labelDark]}>
              Role
            </Text>
            <ButtonSelector
              title=""
              selectedValue={role}
              options={roleOptions}
              isDarkMode={isDarkMode}
              fontSize={settings.fontSize}
              onSelect={(value) => setRole(value as 'waitersCafe' | 'cashierCafe')}
            />
          </View>

          <Button
            variant="primary"
            size="lg"
            fullWidth
            onPress={handleRegister}
            loading={loading}
            disabled={loading}
          >
            Daftar
          </Button>

          <View style={styles.linkContainer}>
            <Text style={[styles.linkText, isDarkMode && styles.linkTextDark]}>
              Sudah punya akun?{' '}
            </Text>
            <Text
              style={styles.linkButton}
              onPress={() => navigation.navigate('Login')}
            >
              Masuk
            </Text>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
};

export default Register;

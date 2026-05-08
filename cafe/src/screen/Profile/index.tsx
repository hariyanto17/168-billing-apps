import { ScrollView, StyleSheet, Text, View, TouchableOpacity, Alert } from 'react-native'
import React from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigation } from '@react-navigation/native'
import { RootState } from '../../store'
import { setColorPreference, setFontSize, FontSizePreference } from '../../store/slice/settingsSlice'
import { clearUser } from '../../store/slice/userSlice'
import { getScaledFontSize, getScaledGap } from '../../constant'

const Profile = () => {
  const dispatch = useDispatch()
  const navigation = useNavigation()
  const settings = useSelector((state: RootState) => state.settings)
  const user = useSelector((state: RootState) => state.user.currentUser)
  const isDarkMode = settings.colorPreference === 'dark'
  const fontSize = settings.fontSize

  const scaledLabelSize = getScaledFontSize(18, fontSize)
  const scaledOptionLabelSize = getScaledFontSize(16, fontSize)
  const scaledUserNameSize = getScaledFontSize(16, fontSize)
  const scaledPadding = getScaledGap('lg', fontSize)

  const handleLogout = () => {
    Alert.alert(
      'Logout',
      'Apakah Anda yakin ingin logout?',
      [
        { text: 'Batal', style: 'cancel' },
        { 
          text: 'Logout', 
          style: 'destructive',
          onPress: () => {
            dispatch(clearUser())
            navigation.navigate('Login' as never)
          }
        },
      ]
    )
  }

  const fontLabelMap = {
    kecil: 'Kecil',
    sedang: 'Sedang',
    besar: 'Besar',
  }

  return (
    <ScrollView 
      style={[styles.container, isDarkMode && styles.containerDark]}
      contentContainerStyle={styles.contentContainer}
    >
      <View style={[styles.section, styles.userInfoSection]}>
        <Text style={[styles.label, isDarkMode && styles.textDark, { fontSize: scaledLabelSize }]}>User Info</Text>
        <Text style={[styles.userName, isDarkMode && styles.textDark, { fontSize: scaledUserNameSize }]}>{user?.name || '-'}</Text>
        <Text style={[styles.userEmail, isDarkMode && styles.textMuted, { fontSize: scaledOptionLabelSize }]}>{user?.email || '-'}</Text>
      </View>

      <View style={[styles.section, styles.settingsCard, isDarkMode && styles.settingsCardDark]}>
        <Text style={[styles.label, isDarkMode && styles.textDark, { fontSize: scaledLabelSize }]}>Pengaturan Tampilan</Text>
        
        <View style={styles.optionGroup}>
          <View style={styles.optionRow}>
            <Text style={[styles.optionLabel, isDarkMode && styles.textDark, { fontSize: scaledOptionLabelSize }]}>Warna</Text>
            <View style={styles.optionsRow}>
              <TouchableOpacity
                style={[
                  styles.optionButtonSmall,
                  styles.optionButtonColor,
                  settings.colorPreference === 'light' && styles.optionButtonActiveLight,
                ]}
                onPress={() => dispatch(setColorPreference('light'))}
              >
                <Text style={[
                  styles.optionText,
                  isDarkMode ? styles.optionTextDarkInactive : styles.optionTextLight,
                  settings.colorPreference === 'light' && styles.optionTextActive,
                ]}>Light</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.optionButtonSmall,
                  styles.optionButtonColor,
                  settings.colorPreference === 'dark' && styles.optionButtonActiveDark,
                ]}
                onPress={() => dispatch(setColorPreference('dark'))}
              >
                <Text style={[
                  styles.optionText,
                  isDarkMode ? styles.optionTextDarkInactive : styles.optionTextLight,
                  settings.colorPreference === 'dark' && styles.optionTextActive,
                ]}>Dark</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={styles.optionGroup}>
          <View style={styles.optionRow}>
            <Text style={[styles.optionLabel, isDarkMode && styles.textDark, { fontSize: scaledOptionLabelSize }]}>Ukuran Font</Text>
            <View style={styles.optionsRow}>
              {(['kecil', 'sedang', 'besar'] as FontSizePreference[]).map((size) => (
                <TouchableOpacity
                  key={size}
                  style={[
                    styles.optionButtonSmall,
                    styles.optionButtonSize,
                    settings.fontSize === size && styles.optionButtonActiveLight,
                    isDarkMode && settings.fontSize === size && styles.optionButtonActiveDark,
                  ]}
                  onPress={() => dispatch(setFontSize(size))}
                >
                  <Text style={[
                    styles.optionText,
                    isDarkMode ? styles.optionTextDarkInactive : styles.optionTextLight,
                    settings.fontSize === size && styles.optionTextActive,
                  ]}>{fontLabelMap[size]}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </View>

      <TouchableOpacity
        style={[styles.logoutButton, { paddingVertical: scaledPadding }]}
        onPress={handleLogout}
      >
        <Text style={[styles.logoutText, { fontSize: scaledUserNameSize }]}>Logout</Text>
      </TouchableOpacity>
    </ScrollView>
  )
}

export default Profile

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  containerDark: {
    backgroundColor: '#020202',
  },
  contentContainer: {
    padding: 16,
    paddingTop: 32,
    paddingBottom: 32,
  },
  section: {
    marginBottom: 24,
  },
  userInfoSection: {
    alignItems: 'center',
  },
  label: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 16,
  },
  optionGroup: {
    marginBottom: 16,
  },
  optionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  optionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 0,
  },
  optionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  optionButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  optionButtonSmall: {
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  optionButtonColor: {
    backgroundColor: '#F8FAFC',
  },
  optionButtonSize: {
    backgroundColor: '#F8FAFC',
  },
  optionButtonActiveLight: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  optionButtonActiveDark: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  optionText: {
    fontSize: 6,
    fontWeight: '600',
    color: '#374151',
  },
  optionTextLight: {
    color: '#374151',
  },
  optionTextDarkInactive: {
    color: '#111827',
  },
  optionTextActive: {
    color: '#FFFFFF',
  },
  settingsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  settingsCardDark: {
    backgroundColor: '#111827',
    borderColor: '#374151',
  },
  userName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 4,
  },
  userEmail: {
    fontSize: 14,
    color: '#6B7280',
  },
  textDark: {
    color: '#F9FAFB',
  },
  textMuted: {
    color: '#9CA3AF',
  },
  logoutButton: {
    backgroundColor: '#EF4444',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 8,
    alignItems: 'center',
    alignSelf: 'center',
    maxWidth: 200,
  },
  logoutText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
})
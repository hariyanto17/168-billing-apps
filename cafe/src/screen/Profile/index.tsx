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
  const scaledOptionLabelSize = getScaledFontSize(14, fontSize)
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
      <View style={styles.section}>
        <Text style={[styles.label, isDarkMode && styles.textDark, { fontSize: scaledLabelSize }]}>User Info</Text>
        <Text style={[styles.userName, isDarkMode && styles.textDark, { fontSize: scaledUserNameSize }]}>{user?.name || '-'}</Text>
        <Text style={[styles.userEmail, isDarkMode && styles.textMuted, { fontSize: scaledOptionLabelSize }]}>{user?.email || '-'}</Text>
      </View>

      <View style={styles.section}>
        <Text style={[styles.label, isDarkMode && styles.textDark, { fontSize: scaledLabelSize }]}>Pengaturan Tampilan</Text>
        
        <View style={styles.optionGroup}>
          <Text style={[styles.optionLabel, isDarkMode && styles.textDark, { fontSize: scaledOptionLabelSize }]}>Warna</Text>
          <View style={styles.optionsRow}>
            <TouchableOpacity
              style={[
                styles.optionButton,
                settings.colorPreference === 'light' && styles.optionButtonActive,
                isDarkMode && styles.optionButtonDark,
              ]}
              onPress={() => dispatch(setColorPreference('light'))}
            >
              <Text style={[
                styles.optionText,
                settings.colorPreference === 'light' && styles.optionTextActive,
              ]}>Light</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.optionButton,
                settings.colorPreference === 'dark' && styles.optionButtonActive,
                isDarkMode && styles.optionButtonDark,
              ]}
              onPress={() => dispatch(setColorPreference('dark'))}
            >
              <Text style={[
                styles.optionText,
                settings.colorPreference === 'dark' && styles.optionTextActive,
              ]}>Dark</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.optionGroup}>
          <Text style={[styles.optionLabel, isDarkMode && styles.textDark, { fontSize: scaledOptionLabelSize }]}>Ukuran Font</Text>
          <View style={styles.optionsRow}>
            {(['kecil', 'sedang', 'besar'] as FontSizePreference[]).map((size) => (
              <TouchableOpacity
                key={size}
                style={[
                  styles.optionButton,
                  settings.fontSize === size && styles.optionButtonActive,
                  isDarkMode && styles.optionButtonDark,
                ]}
                onPress={() => dispatch(setFontSize(size))}
              >
                <Text style={[
                  styles.optionText,
                  settings.fontSize === size && styles.optionTextActive,
                ]}>{fontLabelMap[size]}</Text>
              </TouchableOpacity>
            ))}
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
    paddingBottom: 32,
  },
  section: {
    marginBottom: 24,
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
  optionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  optionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  optionButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
  },
  optionButtonDark: {
    backgroundColor: '#374151',
  },
  optionButtonActive: {
    backgroundColor: '#3B82F6',
  },
  optionText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
  },
  optionTextActive: {
    color: '#FFFFFF',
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
    borderRadius: 8,
    alignItems: 'center',
  },
  logoutText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
})
import { StyleSheet, Text, View, useColorScheme, TouchableOpacity } from 'react-native'
import React, { useState } from 'react'
import { KdsScreen } from '../screen/Kds'

const MainApp = () => {
  const [currentTab, setCurrentTab] = useState<'home' | 'kds'>('home')
  const colorScheme = useColorScheme()
  const isDarkMode = colorScheme === 'dark'

  return (
    <View style={[styles.container, isDarkMode && styles.containerDark]}>
      {currentTab === 'home' ? (
        <View style={styles.content}>
          <Text style={[styles.title, isDarkMode && styles.textDark]}>Main App</Text>
          <Text style={[styles.subtitle, isDarkMode && styles.textMutedDark]}>
            Welcome to the billing app
          </Text>
        </View>
      ) : (
        <KdsScreen />
      )}
      
      {/* Bottom Tab Navigation */}
      <View style={[styles.tabBar, isDarkMode && styles.tabBarDark]}>
        <TouchableOpacity 
          style={styles.tabItem}
          onPress={() => setCurrentTab('home')}
        >
          <Text style={[styles.tabText, currentTab === 'home' && styles.activeTabText, isDarkMode && styles.textDark]}>
            Home
          </Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={styles.tabItem}
          onPress={() => setCurrentTab('kds')}
        >
          <Text style={[styles.tabText, currentTab === 'kds' && styles.activeTabText, isDarkMode && styles.textDark]}>
            KDS
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}

export default MainApp

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  containerDark: {
    backgroundColor: '#020202',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#111827',
  },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 8,
  },
  textDark: {
    color: '#F9FAFB',
  },
  textMutedDark: {
    color: '#9CA3AF',
  },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    paddingBottom: 34, // Safe area for iOS
  },
  tabBarDark: {
    backgroundColor: '#111827',
    borderTopColor: '#374151',
  },
  tabItem: {
    flex: 1,
    paddingVertical: 16,
    alignItems: 'center',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6B7280',
  },
  activeTabText: {
    color: '#3B82F6',
  },
})

import { EmployeeRole } from '@/utils/interface'
import { Image, StyleSheet, Text, View } from '@react-pdf/renderer'

const styles = StyleSheet.create({
  header: {
    position: 'absolute',
    top: 20,
    left: 40,
    right: 40,
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#000',
    paddingBottom: 8,
  },
  titleWrapper: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  logo: {
    width: 46,
    height: 40,
    marginRight: 10,
  },
  title: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  section: {
    marginBottom: 10,
  },
})

interface HeaderProps {
  logo: string

  title: string
}

const Header = ({ logo, title }: HeaderProps) => {
  return (
    <View style={styles.header} fixed>
      <Image src={logo} style={styles.logo} />
      <View style={styles.titleWrapper}>
        <Text style={styles.title}>KONTRAK KERJA KARYAWAN</Text>
        <Text style={styles.title}>168 Billiard & cafe</Text>
        <Text style={styles.title}>JABATAN: {title}</Text>
      </View>

      {/* PEMBUKA */}
    </View>
  )
}

export default Header

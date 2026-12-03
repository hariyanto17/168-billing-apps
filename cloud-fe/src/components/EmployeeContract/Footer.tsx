import { StyleSheet, Text } from '@react-pdf/renderer'

const styles = StyleSheet.create({
  footer: {
    position: 'absolute',
    bottom: 30,
    left: 40,
    right: 40,
    textAlign: 'center',
    fontSize: 10,
  },
})

const Footer = () => {
  return (
    <Text
      fixed
      style={styles.footer}
      render={({ pageNumber, totalPages }) =>
        `Halaman ${pageNumber} dari ${totalPages}`
      }
    />
  )
}

export default Footer

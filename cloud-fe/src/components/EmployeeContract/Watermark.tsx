import { Image, StyleSheet, Text, View } from '@react-pdf/renderer'

const styles = StyleSheet.create({
  watermark: {
    position: 'absolute',
    top: 40,
    left: 40,
    right: 40,
    bottom: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 460,
    height: 400,
    marginRight: 10,
    opacity: 0.2,
  },
})

interface WatermarkProps {
  logo: string
}

const Watermark = ({ logo }: WatermarkProps) => {
  return (
    <View style={styles.watermark} fixed>
      <Image src={logo} style={styles.logo} />
    </View>
  )
}

export default Watermark

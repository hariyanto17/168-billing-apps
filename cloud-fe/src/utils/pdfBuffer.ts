import { renderToBuffer } from '@react-pdf/renderer'
import EmployeeContract from '@/components/EmployeeContract'
import { FormEmployeeContract } from './interface'

type ContractPreviewProps = {
  appLogoUrl: string
  formData: FormEmployeeContract
}

export const pdfBuffer = async (props: ContractPreviewProps) =>
  await renderToBuffer(EmployeeContract(props))

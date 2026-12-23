import { useState } from 'react'
import ScanScreen from './ScanScreen'
import FaceVerificationScreen from './FaceVerificationScreen'
import ActionScreen from './ActionScreen'
import SuccessScreen from './SuccessScreen'

const Kiosk = () => {
  const [screen, setScreen] = useState('scan')
  const [staff, setStaff] = useState(null)
  const [nextAction, setNextAction] = useState('')
  const [verificationToken, setVerificationToken] = useState('')
  // Default to secure mode until the kiosk successfully reads the owner's setting.
  const [faceVerificationEnabled, setFaceVerificationEnabled] = useState(true)
  const [successData, setSuccessData] = useState(null)
  const resetKiosk = () => {
    setStaff(null)
    setNextAction('')
    setVerificationToken('')
    setFaceVerificationEnabled(true)
    setSuccessData(null)
    setScreen('scan')
  }
  switch (screen) {
    case 'scan':
      return <ScanScreen
        setScreen={setScreen}
        setStaff={setStaff}
        setNextAction={setNextAction}
        setFaceVerificationEnabled={setFaceVerificationEnabled}
      />
    case 'face':
      return (
        <FaceVerificationScreen
          staff={staff}
          setVerificationToken={setVerificationToken}
          setScreen={setScreen}
          onCancel={resetKiosk}
        />
      )
    case 'action':
      return (
        <ActionScreen
          staff={staff}
          nextAction={nextAction}
          verificationToken={verificationToken}
          faceVerificationEnabled={faceVerificationEnabled}
          setScreen={setScreen}
          setSuccessData={setSuccessData}
        />
      )
    case 'success':
      return <SuccessScreen staff={staff} successData={successData} setScreen={resetKiosk} />
    default:
      return null
  }
}
export default Kiosk

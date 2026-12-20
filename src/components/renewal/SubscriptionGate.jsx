import React, { useCallback, useEffect, useState } from 'react'
import { CSpinner } from '@coreui/react'
import { getRenewalStatus } from './renewalApi'
import SubscriptionBanner from './SubscriptionBanner'
import PlanExpiredPage from './PlanExpiredPage'

export default function SubscriptionGate({ children }) {
  const [subscription, setSubscription] = useState(null)
  const [checking, setChecking] = useState(true)
  const [requestFailed, setRequestFailed] = useState(false)

  const refreshStatus = useCallback(async () => {
    try {
      const status = await getRenewalStatus()
      setSubscription(status)
      setRequestFailed(false)
    } catch (error) {
      // Fail open on network/API errors so a temporary outage cannot lock out a live salon.
      // The backend must also enforce expiry on protected business APIs.
      console.error('Unable to check subscription status:', error?.response?.data || error.message)
      setRequestFailed(true)
    } finally {
      setChecking(false)
    }
  }, [])

  useEffect(() => {
    refreshStatus()
    const poll = window.setInterval(refreshStatus, 60000)
    const onFocus = () => refreshStatus()
    window.addEventListener('focus', onFocus)
    return () => {
      window.clearInterval(poll)
      window.removeEventListener('focus', onFocus)
    }
  }, [refreshStatus])

  if (checking) {
    return (
      <div className="renewal-loading-screen">
        <CSpinner color="warning" />
        <span>Checking subscription status...</span>
      </div>
    )
  }

  const expired =
    !requestFailed &&
    subscription &&
    (subscription.isActive === false ||
      (subscription.expiresAt && new Date(subscription.expiresAt).getTime() <= Date.now()))

  if (expired) return <PlanExpiredPage subscription={subscription} />

  return (
    <>
      {!requestFailed && subscription?.expiresAt && <SubscriptionBanner subscription={subscription} />}
      {children}
    </>
  )
}

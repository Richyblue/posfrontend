import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CButton } from '@coreui/react'
import { formatNaira } from './renewalApi'

const getCountdown = (expiry) => {
  const difference = Math.max(0, new Date(expiry).getTime() - Date.now())
  const days = Math.floor(difference / 86400000)
  const hours = Math.floor((difference % 86400000) / 3600000)
  const minutes = Math.floor((difference % 3600000) / 60000)
  const seconds = Math.floor((difference % 60000) / 1000)
  return { difference, days, hours, minutes, seconds }
}

export default function SubscriptionBanner({ subscription }) {
  const navigate = useNavigate()
  const [countdown, setCountdown] = useState(() => getCountdown(subscription.expiresAt))

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdown(getCountdown(subscription.expiresAt))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [subscription.expiresAt])

  if (!subscription?.expiresAt || countdown.difference <= 0) return null

  return (
    <div className="renewal-countdown-banner" role="status">
      <div className="renewal-banner-copy">
        <span className="renewal-banner-eyebrow">SUBSCRIPTION RENEWAL</span>
        <strong>Your Princess Salon POS plan expires in</strong>
        <span className="renewal-banner-time" aria-live="off">
          {countdown.days}d {String(countdown.hours).padStart(2, '0')}h{' '}
          {String(countdown.minutes).padStart(2, '0')}m {String(countdown.seconds).padStart(2, '0')}
          s
        </span>
      </div>
      <div className="renewal-banner-action">
        <span className="renewal-banner-price">
          {formatNaira(subscription.renewalAmount)} renewal
        </span>
        <CButton
          color="warning"
          className="renewal-banner-button"
          onClick={() => navigate('/renewal')}
        >
          Renew Now
        </CButton>
      </div>
    </div>
  )
}

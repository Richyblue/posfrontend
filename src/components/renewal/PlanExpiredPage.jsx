import React from 'react'
import { CButton } from '@coreui/react'
import { useNavigate } from 'react-router-dom'
import { formatNaira, getStoredUser } from './renewalApi'

export default function PlanExpiredPage({ subscription }) {
  const navigate = useNavigate()
  const user = getStoredUser()
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin'
  const amount = Number(subscription?.renewalAmount ?? 650000)
  const fee = Number(subscription?.gatewayFeeEstimate ?? 5000)

  return (
    <main className="plan-expired-screen">
      <section className="plan-expired-card">
        <div className="plan-expired-emblem">!</div>
        <span className="plan-expired-kicker">PRINCESS SALON POS</span>
        <h1>Subscription Expired</h1>
        <p className="plan-expired-description">
          Your POS subscription has expired. Renew your plan to restore access to your salon
          dashboard and daily operations.
        </p>

        <div className="plan-expired-summary">
          <div>
            <span>Renewal duration</span>
            <strong>{subscription?.renewalMonths || 12} months</strong>
          </div>
          <div>
            <span>Renewal amount</span>
            <strong>{formatNaira(amount)}</strong>
          </div>
          <div>
            <span>Estimated payment fee</span>
            <strong>{formatNaira(fee)}</strong>
          </div>
          <div className="plan-expired-total">
            <span>Estimated total</span>
            <strong>{formatNaira(amount + fee)}</strong>
          </div>
        </div>

        {isAdmin ? (
          <CButton color="warning" size="lg" className="plan-expired-button" onClick={() => navigate('/renewal')}>
            Renew Subscription
          </CButton>
        ) : (
          <div className="plan-expired-contact">
            Please contact your salon administrator to renew the subscription.
          </div>
        )}

        <small className="plan-expired-footnote">
          Access is restored automatically after Flutterwave confirms successful payment.
        </small>
      </section>
    </main>
  )
}

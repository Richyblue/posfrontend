import React, { useEffect, useState } from 'react'
import { CAlert, CButton, CCard, CCardBody, CSpinner } from '@coreui/react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { formatNaira, getRenewalStatus, getStoredUser, startRenewalCheckout } from './renewalApi'

export default function RenewalPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [subscription, setSubscription] = useState(null)
  const [loading, setLoading] = useState(true)
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState('')
  const user = getStoredUser()
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin'
  const paymentState = searchParams.get('payment')

  useEffect(() => {
    let mounted = true
    getRenewalStatus()
      .then((data) => {
        if (mounted) setSubscription(data)
      })
      .catch((err) => {
        console.error('Renewal status load failed:', err)
        if (mounted) setError('Unable to load the current renewal details. Please refresh and try again.')
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [])

  const beginPayment = async () => {
    setError('')
    setPaying(true)
    try {
      const checkout = await startRenewalCheckout()
      if (!checkout?.checkoutUrl) throw new Error('Flutterwave checkout link was not returned.')
      window.location.assign(checkout.checkoutUrl)
    } catch (err) {
      console.error('Renewal checkout failed:', err?.response?.data || err)
      setError(err?.response?.data?.message || err.message || 'Unable to start payment. Please try again.')
      setPaying(false)
    }
  }

  if (loading) {
    return (
      <div className="renewal-page-loading">
        <CSpinner color="warning" />
        <span>Loading renewal details...</span>
      </div>
    )
  }

  const amount = Number(subscription?.renewalAmount ?? 650000)
  const fee = Number(subscription?.gatewayFeeEstimate ?? 5000)
  const total = Number(subscription?.expectedTotal ?? amount + fee)

  return (
    <main className="renewal-page">
      <div className="renewal-page-top">
        <button className="renewal-back-link" onClick={() => navigate(-1)} type="button">
          ← Back to POS
        </button>
        <span>PRINCESS SALON POS</span>
      </div>

      <CCard className="renewal-payment-card">
        <CCardBody>
          <div className="renewal-payment-icon">✦</div>
          <span className="renewal-page-kicker">SUBSCRIPTION MANAGEMENT</span>
          <h1>Renew your plan</h1>
          <p className="renewal-page-description">
            Continue using Princess Salon POS with uninterrupted access to your salon management tools.
          </p>

          {paymentState === 'successful' && (
            <CAlert color="success">
              Payment verification was successful. Your subscription status is being refreshed.
            </CAlert>
          )}
          {paymentState === 'verification_pending' && (
            <CAlert color="warning">
              Your payment is awaiting verification. Please allow a moment and refresh this page.
            </CAlert>
          )}
          {paymentState === 'not_completed' && (
            <CAlert color="warning">
              The payment was not completed. Your subscription has not been renewed.
            </CAlert>
          )}
          {error && <CAlert color="danger">{error}</CAlert>}

          <div className="renewal-plan-box">
            <div className="renewal-plan-heading">
              <div>
                <span className="renewal-plan-label">CURRENT PLAN</span>
                <strong>{subscription?.name || 'Princess Salon POS'}</strong>
              </div>
              <span className="renewal-plan-duration">{subscription?.renewalMonths || 12} MONTHS</span>
            </div>
            <div className="renewal-price-row">
              <span>Renewal price</span>
              <strong>{formatNaira(amount)}</strong>
            </div>
            <div className="renewal-price-row">
              <span>Estimated Flutterwave fee</span>
              <strong>{formatNaira(fee)}</strong>
            </div>
            <div className="renewal-total-row">
              <span>Estimated amount to pay</span>
              <strong>{formatNaira(total)}</strong>
            </div>
            <small>Gateway fees are estimates and may differ from the final amount charged by Flutterwave.</small>
          </div>

          {isAdmin ? (
            <CButton
              color="warning"
              size="lg"
              className="renewal-pay-button"
              disabled={paying}
              onClick={beginPayment}
            >
              {paying ? <><CSpinner size="sm" className="me-2" /> Connecting to Flutterwave...</> : 'Continue to Secure Payment'}
            </CButton>
          ) : (
            <CAlert color="info">
              Only a salon administrator can initiate subscription payment. Please contact your administrator.
            </CAlert>
          )}

          <div className="renewal-secure-note">Secure payment powered by Flutterwave</div>
        </CCardBody>
      </CCard>
    </main>
  )
}

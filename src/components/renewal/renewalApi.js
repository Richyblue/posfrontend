import axios from 'axios'

const API_BASE = String(import.meta.env.VITE_BACKEND_URL || '').replace(/\/?$/, '/')

export const getRenewalStatus = async () => {
  const token = localStorage.getItem('token')
  const response = await axios.get(`${API_BASE}api/v1/renewal/status`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    timeout: 15000,
  })
  return response?.data?.data || null
}

export const startRenewalCheckout = async () => {
  const token = localStorage.getItem('token')
  const response = await axios.post(
    `${API_BASE}api/v1/renewal/checkout`,
    {},
    {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      timeout: 20000,
    },
  )
  return response?.data?.data || null
}

export const formatNaira = (amount) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(Number(amount || 0))

export const getStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null')
  } catch {
    return null
  }
}

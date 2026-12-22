import React, { useEffect, useMemo, useState } from 'react'
import axios from 'axios'

const money = (value) =>
  `₦${Number(value || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const panelStyle = {
  position: 'fixed',
  inset: 0,
  zIndex: 12000,
  display: 'flex',
  justifyContent: 'flex-end',
  background: 'rgba(0,0,0,.68)',
  backdropFilter: 'blur(5px)',
}

const fieldStyle = {
  width: '100%',
  height: 42,
  border: '1px solid #343c42',
  borderRadius: 8,
  background: '#151c1c',
  color: '#f4f7f5',
  padding: '0 12px',
  outline: 'none',
  fontSize: 13,
}

const labelStyle = {
  display: 'block',
  marginBottom: 7,
  color: '#9aa8a1',
  fontSize: 10,
  fontWeight: 800,
  letterSpacing: '.09em',
  textTransform: 'uppercase',
}

const goldButton = {
  border: '1px solid #c7a85a',
  borderRadius: 8,
  background: 'linear-gradient(135deg,#d8bd78,#b28b3e)',
  color: '#111713',
  padding: '11px 16px',
  fontSize: 11,
  fontWeight: 900,
  letterSpacing: '.04em',
  cursor: 'pointer',
}

const secondaryButton = {
  border: '1px solid #39433e',
  borderRadius: 8,
  background: '#1a2220',
  color: '#dce5df',
  padding: '10px 14px',
  fontSize: 11,
  fontWeight: 800,
  cursor: 'pointer',
}

const parseSaleData = (value) => {
  if (!value) return {}
  if (typeof value === 'object') return value
  if (typeof value === 'string') {
    try {
      return JSON.parse(value)
    } catch (error) {
      console.error('Invalid manual sale data:', error)
      return {}
    }
  }
  return {}
}

const statusColors = {
  pending: '#e0bd70',
  processing: '#80b8e8',
  approved: '#70c997',
  rejected: '#e08c80',
}

export default function ManualSalesDrawer({
  visible,
  onClose,
  API_URL,
  currentUser,
  cart = [],
  selectedCustomer,
  discount = 0,
  subtotal = 0,
  total = 0,
  staff = [],
  customers = [],
}) {
  const isAdmin = ['admin', 'manager'].includes(String(currentUser?.role || '').toLowerCase())
  const [tab, setTab] = useState(isAdmin ? 'approvals' : 'submit')
  const [transactionDate, setTransactionDate] = useState(new Date().toLocaleDateString('en-CA'))
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [serviceType, setServiceType] = useState('in_salon')
  const [serviceProviderId, setServiceProviderId] = useState('')
  const [note, setNote] = useState('')
  const [entryReason, setEntryReason] = useState('system_downtime')
  const [status, setStatus] = useState('pending')
  const [records, setRecords] = useState([])
  const [myRecords, setMyRecords] = useState([])
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [selectedRecord, setSelectedRecord] = useState(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [search, setSearch] = useState('')
  const [message, setMessage] = useState('')
  const token = localStorage.getItem('token')
  const headers = { Authorization: `Bearer ${token}` }
  const baseUrl = `${API_URL}api/v1`

  useEffect(() => {
    if (visible) {
      setMessage('')
      if (isAdmin && tab === 'approvals') loadRecords(status)
      if (tab === 'my-submissions') loadMySubmissions()
    }
    // Intentionally fetch only when drawer opens or selected status changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, status, tab])

  const loadRecords = async (nextStatus = status) => {
    try {
      setLoading(true)
      const response = await axios.get(`${baseUrl}/manual-sales`, {
        params: { status: nextStatus },
        headers,
      })
      setRecords(response.data?.manualSales || [])
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to load manual sales.')
    } finally {
      setLoading(false)
    }
  }

  // Staff progress view: retrieve each status using the existing manual-sales endpoint.
  // The backend must scope non-admin results to the authenticated user's submittedById.
  const loadMySubmissions = async () => {
    try {
      setLoading(true)
      const statuses = ['pending', 'processing', 'approved', 'rejected']
      const responses = await Promise.all(
        statuses.map((nextStatus) =>
          axios.get(`${baseUrl}/manual-sales`, {
            params: { status: nextStatus, mine: true },
            headers,
          }),
        ),
      )
      const combined = responses.flatMap((response) => response.data?.manualSales || [])
      const unique = Array.from(new Map(combined.map((record) => [record.id, record])).values())
      unique.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      setMyRecords(unique)
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to load your submissions.')
    } finally {
      setLoading(false)
    }
  }

  const submitManualSale = async () => {
    if (!cart.length) {
      setMessage('Add at least one service or product to the POS cart first.')
      return
    }
    if (!transactionDate) {
      setMessage('Select the actual transaction date.')
      return
    }
    if (!entryReason) {
      setMessage('Select why this sale was not recorded at the time.')
      return
    }
    try {
      setSubmitting(true)
      setMessage('')
      const saleData = {
        customerId: selectedCustomer?.id || null,
        staffId: serviceProviderId ? Number(serviceProviderId) : null,
        serviceProviderId: serviceProviderId ? Number(serviceProviderId) : null,
        items: cart,
        discount: Number(discount || 0),
        paymentMethod,
        serviceType,
        note: note.trim() || null,
        entryReason,
        subtotal: Number(subtotal || 0),
        totalAmount: Number(total || 0),
        serviceStaffAssignments: [],
        // Manual submissions are pending only. Do not redeem points or
        // perform any client-side stock, commission or loyalty operations.
        usePoints: false,
        redeemPoints: 0,
      }

      const response = await axios.post(
        `${baseUrl}/manual-sales`,
        { transactionDate, saleData },
        { headers },
      )
      setMessage(response.data?.message || 'Manual sale submitted for approval.')
      setNote('')
      setEntryReason('system_downtime')
      if (isAdmin) {
        setTab('approvals')
        setStatus('pending')
        await loadRecords('pending')
      }
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to submit manual sale.')
    } finally {
      setSubmitting(false)
    }
  }

  const approveRecord = async (record) => {
    if (
      !window.confirm(
        `Approve manual sale #${record.id}? This will post it as an official POS sale.`,
      )
    )
      return
    try {
      setSubmitting(true)
      setMessage('')
      await axios.post(`${baseUrl}/manual-sales/${record.id}/approve`, {}, { headers })
      setMessage(`Manual sale #${record.id} approved and posted.`)
      setSelectedRecord(null)
      await loadRecords(status)
    } catch (error) {
      setMessage(error.response?.data?.message || 'Approval failed.')
      await loadRecords(status)
    } finally {
      setSubmitting(false)
    }
  }

  const rejectRecord = async (record) => {
    if (!rejectionReason.trim()) {
      setMessage('Enter a reason before rejecting this submission.')
      return
    }
    try {
      setSubmitting(true)
      setMessage('')
      await axios.post(
        `${baseUrl}/manual-sales/${record.id}/reject`,
        { rejectionReason: rejectionReason.trim() },
        { headers },
      )
      setMessage(`Manual sale #${record.id} rejected.`)
      setSelectedRecord(null)
      setRejectionReason('')
      await loadRecords(status)
    } catch (error) {
      setMessage(error.response?.data?.message || 'Rejection failed.')
    } finally {
      setSubmitting(false)
    }
  }

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return records
    return records.filter((record) =>
      [record.id, record.status, record.transactionDate, record.submittedById]
        .join(' ')
        .toLowerCase()
        .includes(q),
    )
  }, [records, search])

  if (!visible) return null

  const saleDataFor = (record) => parseSaleData(record?.saleData)
  const itemsFor = (record) =>
    Array.isArray(saleDataFor(record)?.items) ? saleDataFor(record).items : []
  const recordTotal = (record) =>
    saleDataFor(record)?.totalAmount ??
    saleDataFor(record)?.subtotal ??
    itemsFor(record).reduce(
      (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1),
      0,
    )

  return (
    <div
      style={panelStyle}
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Manual sales drawer"
        style={{
          width: 'min(760px, 100vw)',
          height: '100%',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          color: '#edf3ef',
          background: '#0d1412',
          borderLeft: '1px solid rgba(202,173,103,.35)',
          boxShadow: '-24px 0 70px rgba(0,0,0,.45)',
        }}
      >
        <header
          style={{
            padding: '22px 26px 18px',
            background: 'linear-gradient(120deg,#17241e,#101815 65%,#211d13)',
            borderBottom: '1px solid #303b34',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 16,
              alignItems: 'flex-start',
            }}
          >
            <div>
              <div
                style={{ color: '#c8aa64', fontSize: 9, fontWeight: 900, letterSpacing: '.2em' }}
              >
                IMVON • SALES CONTROL
              </div>
              <h2
                style={{
                  margin: '8px 0 5px',
                  fontSize: 23,
                  fontWeight: 800,
                  letterSpacing: '-.03em',
                }}
              >
                Manual Sales
              </h2>
              <div style={{ color: '#9aa79f', fontSize: 11 }}>
                Record historical transactions and manage owner approval
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="Close drawer"
              style={{
                width: 36,
                height: 36,
                borderRadius: 9,
                border: '1px solid #3a463e',
                background: '#1a241e',
                color: '#d9e1db',
                fontSize: 20,
                cursor: 'pointer',
              }}
            >
              ×
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 18 }}>
            {isAdmin && (
              <button
                onClick={() => setTab('approvals')}
                style={{
                  ...secondaryButton,
                  background: tab === 'approvals' ? '#c8aa64' : '#1a2220',
                  color: tab === 'approvals' ? '#101510' : '#dce5df',
                  borderColor: tab === 'approvals' ? '#c8aa64' : '#39433e',
                }}
              >
                APPROVAL QUEUE
              </button>
            )}
            <button
              onClick={() => setTab('submit')}
              style={{
                ...secondaryButton,
                background: tab === 'submit' ? '#c8aa64' : '#1a2220',
                color: tab === 'submit' ? '#101510' : '#dce5df',
                borderColor: tab === 'submit' ? '#c8aa64' : '#39433e',
              }}
            >
              NEW SUBMISSION
            </button>
            <button
              onClick={() => setTab('my-submissions')}
              style={{
                ...secondaryButton,
                background: tab === 'my-submissions' ? '#c8aa64' : '#1a2220',
                color: tab === 'my-submissions' ? '#101510' : '#dce5df',
                borderColor: tab === 'my-submissions' ? '#c8aa64' : '#39433e',
              }}
            >
              MY SUBMISSIONS
            </button>
          </div>
        </header>

        {message && (
          <div
            style={{
              margin: '14px 22px 0',
              padding: '11px 13px',
              borderRadius: 8,
              border: '1px solid #66552f',
              background: '#241f13',
              color: '#e8d6a7',
              fontSize: 11,
            }}
          >
            {message}
          </div>
        )}

        <div style={{ flex: 1, overflowY: 'auto', padding: 22 }}>
          {tab === 'submit' && (
            <div>
              <div
                style={{
                  padding: 16,
                  borderRadius: 12,
                  border: '1px solid #34443a',
                  background: 'linear-gradient(135deg,#17241d,#141b18)',
                  marginBottom: 18,
                }}
              >
                <div
                  style={{ color: '#c8aa64', fontSize: 9, fontWeight: 900, letterSpacing: '.12em' }}
                >
                  TRANSACTION SNAPSHOT
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 12,
                    marginTop: 12,
                  }}
                >
                  <div>
                    <div style={{ color: '#8f9c94', fontSize: 10 }}>ITEMS IN CURRENT POS CART</div>
                    <div style={{ fontSize: 23, fontWeight: 800 }}>{cart.length}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ color: '#8f9c94', fontSize: 10 }}>SUBMISSION VALUE</div>
                    <div style={{ color: '#d5b66f', fontSize: 23, fontWeight: 800 }}>
                      {money(total)}
                    </div>
                  </div>
                </div>
                <div style={{ marginTop: 10, color: '#9eaaa2', fontSize: 11 }}>
                  {selectedCustomer?.fullname || 'Walk-in customer'} ·{' '}
                  {cart.length ? 'Ready to submit' : 'Your POS cart is empty'}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div>
                  <label style={labelStyle}>Actual transaction date</label>
                  <input
                    type="date"
                    value={transactionDate}
                    max={new Date().toLocaleDateString('en-CA')}
                    onChange={(e) => setTransactionDate(e.target.value)}
                    style={fieldStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Payment method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    style={fieldStyle}
                  >
                    <option value="cash">Cash</option>
                    <option value="transfer">Transfer</option>
                    <option value="pos">POS</option>
                    <option value="mixed">Mixed</option>
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Service type</label>
                  <select
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value)}
                    style={fieldStyle}
                  >
                    <option value="in_salon">In salon</option>
                    <option value="home_service">Home service</option>
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Primary service provider</label>
                  <select
                    value={serviceProviderId}
                    onChange={(e) => setServiceProviderId(e.target.value)}
                    style={fieldStyle}
                  >
                    <option value="">Select staff (optional)</option>
                    {staff.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.User?.fullname ||
                          member.user?.fullname ||
                          member.fullname ||
                          `Staff #${member.id}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ marginTop: 15 }}>
                <label style={labelStyle}>Why was this sale not recorded at the time? *</label>
                <select value={entryReason} onChange={(e) => setEntryReason(e.target.value)} style={fieldStyle}>
                  <option value="system_downtime">System / VPS downtime</option>
                  <option value="network_failure">Internet / network failure</option>
                  <option value="pos_error">POS system error</option>
                  <option value="other">Other operational reason</option>
                </select>
              </div>
              <div style={{ marginTop: 15 }}>
                <label style={labelStyle}>Submission note</label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  placeholder="Optional context about this historical transaction"
                  style={{ ...fieldStyle, height: 'auto', padding: 12, resize: 'vertical' }}
                />
              </div>

              <div
                style={{
                  marginTop: 20,
                  border: '1px solid #303b34',
                  borderRadius: 10,
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    padding: '12px 14px',
                    background: '#17201b',
                    color: '#c8aa64',
                    fontSize: 9,
                    fontWeight: 900,
                    letterSpacing: '.12em',
                  }}
                >
                  CART ITEMS • {cart.length}
                </div>
                {cart.length === 0 ? (
                  <div style={{ padding: 22, color: '#8f9c94', textAlign: 'center', fontSize: 11 }}>
                    Add services or products to the existing POS cart before opening this drawer.
                  </div>
                ) : (
                  cart.map((item, index) => (
                    <div
                      key={`${item.type}-${item.id}-${index}`}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 12,
                        padding: '11px 14px',
                        borderTop: '1px solid #29332d',
                        fontSize: 11,
                      }}
                    >
                      <div>
                        <div style={{ color: '#e7eee9', fontWeight: 700 }}>
                          {item.name || item.productName || item.serviceName || `Item #${item.id}`}
                        </div>
                        <div style={{ color: '#89978e', marginTop: 3 }}>
                          {item.type || 'item'} · Qty {item.quantity || 1}
                        </div>
                      </div>
                      <div style={{ color: '#d5b66f', fontWeight: 800 }}>
                        {money(Number(item.price || 0) * Number(item.quantity || 1))}
                      </div>
                    </div>
                  ))
                )}
                <div style={{ padding: 14, borderTop: '1px solid #3a463e', background: '#121a16' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      color: '#9eaaa2',
                      fontSize: 11,
                    }}
                  >
                    <span>Subtotal</span>
                    <span>{money(subtotal)}</span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      color: '#9eaaa2',
                      fontSize: 11,
                      marginTop: 7,
                    }}
                  >
                    <span>Discount</span>
                    <span>{money(discount)}</span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      color: '#d5b66f',
                      fontSize: 15,
                      fontWeight: 900,
                      marginTop: 10,
                    }}
                  >
                    <span>Proposed total</span>
                    <span>{money(total)}</span>
                  </div>
                </div>
              </div>
              <div style={{ marginTop: 14, color: '#89978e', fontSize: 10, lineHeight: 1.6 }}>
                This submission remains pending. It will not become an official sale or affect
                stock, commissions or loyalty points until the owner approves it.
              </div>
              <button
                disabled={submitting || !cart.length}
                onClick={submitManualSale}
                style={{
                  ...goldButton,
                  width: '100%',
                  marginTop: 18,
                  opacity: submitting || !cart.length ? 0.55 : 1,
                }}
              >
                {submitting ? 'SUBMITTING…' : 'SUBMIT FOR OWNER APPROVAL'}
              </button>
            </div>
          )}

          {tab === 'my-submissions' && (
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 10,
                  alignItems: 'center',
                  marginBottom: 15,
                }}
              >
                <div>
                  <div
                    style={{
                      color: '#c8aa64',
                      fontSize: 10,
                      fontWeight: 900,
                      letterSpacing: '.12em',
                    }}
                  >
                    SUBMISSION PROGRESS
                  </div>
                  <div style={{ color: '#9aa79f', fontSize: 11, marginTop: 5 }}>
                    Track your manual sales and read updates from the administrator.
                  </div>
                </div>
                <button onClick={loadMySubmissions} style={secondaryButton}>
                  REFRESH
                </button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 14 }}>
                {['pending', 'processing', 'approved', 'rejected'].map((itemStatus) => (
                  <span
                    key={itemStatus}
                    style={{
                      padding: '7px 10px',
                      borderRadius: 20,
                      border: `1px solid ${statusColors[itemStatus]}`,
                      color: statusColors[itemStatus],
                      fontSize: 9,
                      fontWeight: 900,
                      textTransform: 'uppercase',
                    }}
                  >
                    {itemStatus}:{' '}
                    {myRecords.filter((record) => record.status === itemStatus).length}
                  </span>
                ))}
              </div>

              {loading ? (
                <div style={{ padding: 30, textAlign: 'center', color: '#a8b4ac' }}>
                  Loading your submissions…
                </div>
              ) : myRecords.length === 0 ? (
                <div
                  style={{
                    padding: 35,
                    textAlign: 'center',
                    border: '1px dashed #3b473f',
                    borderRadius: 12,
                    color: '#8f9c94',
                  }}
                >
                  You have no manual sale submissions yet.
                </div>
              ) : (
                myRecords.map((record) => {
                  const saleData = saleDataFor(record)
                  const adminMessage =
                    record.adminMessage ||
                    record.messageFromAdmin ||
                    record.rejectionReason ||
                    record.adminNote ||
                    ''
                  return (
                    <section
                      key={record.id}
                      style={{
                        marginBottom: 12,
                        padding: 14,
                        border: '1px solid #303b34',
                        borderRadius: 11,
                        background: '#141c18',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 10,
                          alignItems: 'center',
                        }}
                      >
                        <strong style={{ fontSize: 12 }}>Manual Sale #{record.id}</strong>
                        <span
                          style={{
                            color: statusColors[record.status] || '#a8b4ac',
                            fontSize: 9,
                            fontWeight: 900,
                            textTransform: 'uppercase',
                          }}
                        >
                          {record.status}
                        </span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 10,
                          marginTop: 8,
                          color: '#9aa79f',
                          fontSize: 10,
                        }}
                      >
                        <span>Transaction: {record.transactionDate || '—'}</span>
                        <strong style={{ color: '#d5b66f' }}>{money(recordTotal(record))}</strong>
                      </div>
                      <div style={{ marginTop: 10, borderTop: '1px solid #29332d', paddingTop: 9 }}>
                        <div
                          style={{
                            color: '#c8aa64',
                            fontSize: 9,
                            fontWeight: 900,
                            letterSpacing: '.1em',
                            marginBottom: 6,
                          }}
                        >
                          SUBMITTED ITEMS ({itemsFor(record).length})
                        </div>
                        {itemsFor(record).length ? (
                          itemsFor(record).map((item, index) => (
                            <div
                              key={`${record.id}-${index}`}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                gap: 10,
                                padding: '5px 0',
                                color: '#dce5df',
                                fontSize: 10,
                              }}
                            >
                              <span>
                                {item.name ||
                                  item.productName ||
                                  item.serviceName ||
                                  `Item #${item.id}`}{' '}
                                × {item.quantity || 1}
                              </span>
                              <strong>
                                {money(Number(item.price || 0) * Number(item.quantity || 1))}
                              </strong>
                            </div>
                          ))
                        ) : (
                          <div style={{ color: '#89978e', fontSize: 10 }}>
                            No item details were returned.
                          </div>
                        )}
                      </div>
                      {adminMessage && (
                        <div
                          style={{
                            marginTop: 10,
                            padding: 10,
                            borderRadius: 8,
                            background: '#241f13',
                            border: '1px solid #66552f',
                          }}
                        >
                          <div
                            style={{
                              color: '#c8aa64',
                              fontSize: 9,
                              fontWeight: 900,
                              marginBottom: 5,
                            }}
                          >
                            MESSAGE FROM ADMIN
                          </div>
                          <div style={{ color: '#e8d6a7', fontSize: 11, whiteSpace: 'pre-wrap' }}>
                            {adminMessage}
                          </div>
                        </div>
                      )}
                      {record.status === 'approved' && (
                        <div style={{ marginTop: 9, color: '#79c99a', fontSize: 10 }}>
                          Approved{' '}
                          {record.approvedAt
                            ? `on ${new Date(record.approvedAt).toLocaleString()}`
                            : ''}
                          .{record.linkedSaleId ? ` POS Sale ID: ${record.linkedSaleId}` : ''}
                        </div>
                      )}
                      {record.status === 'processing' && (
                        <div style={{ marginTop: 9, color: '#80b8e8', fontSize: 10 }}>
                          Your submission is being processed.
                        </div>
                      )}
                      {record.status === 'pending' && (
                        <div style={{ marginTop: 9, color: '#e0bd70', fontSize: 10 }}>
                          Awaiting administrator review.
                        </div>
                      )}
                      {record.status === 'rejected' && (
                        <div style={{ marginTop: 9, color: '#e08c80', fontSize: 10 }}>
                          This submission was rejected. Review the administrator's message above.
                        </div>
                      )}
                    </section>
                  )
                })
              )}
            </div>
          )}

          {tab === 'approvals' && isAdmin && (
            <div>
              <div
                style={{
                  display: 'flex',
                  gap: 10,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  marginBottom: 15,
                }}
              >
                <div style={{ flex: 1, minWidth: 150 }}>
                  <label style={labelStyle}>Queue status</label>
                  <select
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value)
                      setSelectedRecord(null)
                    }}
                    style={fieldStyle}
                  >
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                    <option value="processing">Processing</option>
                  </select>
                </div>
                <div style={{ flex: 1, minWidth: 150 }}>
                  <label style={labelStyle}>Search queue</label>
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="ID, date or status"
                    style={fieldStyle}
                  />
                </div>
                <button
                  onClick={() => loadRecords(status)}
                  style={{ ...secondaryButton, alignSelf: 'flex-end', height: 42 }}
                >
                  REFRESH
                </button>
              </div>

              {loading ? (
                <div style={{ padding: 35, textAlign: 'center', color: '#a8b4ac' }}>
                  Loading submissions…
                </div>
              ) : filteredRecords.length === 0 ? (
                <div
                  style={{
                    padding: 38,
                    textAlign: 'center',
                    border: '1px dashed #3b473f',
                    borderRadius: 12,
                    color: '#8f9c94',
                  }}
                >
                  <div style={{ fontSize: 24, marginBottom: 8 }}>✓</div>
                  No {status} manual sales found.
                </div>
              ) : (
                filteredRecords.map((record) => (
                  <button
                    key={record.id}
                    onClick={() => {
                      setSelectedRecord(record)
                      setRejectionReason('')
                    }}
                    style={{
                      display: 'block',
                      width: '100%',
                      textAlign: 'left',
                      marginBottom: 9,
                      padding: 14,
                      border:
                        selectedRecord?.id === record.id
                          ? '1px solid #c8aa64'
                          : '1px solid #303b34',
                      borderRadius: 10,
                      background: selectedRecord?.id === record.id ? '#20271e' : '#141c18',
                      color: '#e7eee9',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                      <strong style={{ fontSize: 12 }}>Manual Sale #{record.id}</strong>
                      <span
                        style={{
                          color:
                            record.status === 'pending'
                              ? '#e0bd70'
                              : record.status === 'approved'
                                ? '#70c997'
                                : '#e08c80',
                          fontSize: 9,
                          fontWeight: 900,
                          textTransform: 'uppercase',
                        }}
                      >
                        {record.status}
                      </span>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 10,
                        marginTop: 9,
                        color: '#9aa79f',
                        fontSize: 10,
                      }}
                    >
                      <span>Transaction: {record.transactionDate || '—'}</span>
                      <span style={{ color: '#d5b66f', fontWeight: 800 }}>
                        {money(recordTotal(record))}
                      </span>
                    </div>
                    <div style={{ marginTop: 5, color: '#718077', fontSize: 9 }}>
                      Submitted{' '}
                      {record.createdAt ? new Date(record.createdAt).toLocaleString() : '—'} ·{' '}
                      {record.SubmittedBy?.fullname ||
                        record.SubmittedBy?.name ||
                        record.submittedByName ||
                        `User #${record.submittedById}`}
                    </div>
                  </button>
                ))
              )}

              {selectedRecord && (
                <section
                  style={{
                    marginTop: 18,
                    border: '1px solid #66552f',
                    borderRadius: 12,
                    overflow: 'hidden',
                  }}
                >
                  <div style={{ padding: 14, background: '#241f13' }}>
                    <div
                      style={{
                        color: '#c8aa64',
                        fontSize: 9,
                        fontWeight: 900,
                        letterSpacing: '.12em',
                      }}
                    >
                      SUBMISSION REVIEW
                    </div>
                    <h3 style={{ margin: '6px 0 0', fontSize: 16 }}>
                      Manual Sale #{selectedRecord.id}
                    </h3>
                    <div style={{ color: '#a99b78', fontSize: 10, marginTop: 5 }}>
                      Actual transaction date: {selectedRecord.transactionDate}
                    </div>
                  </div>
                  <div style={{ padding: 14 }}>
                    {itemsFor(selectedRecord).map((item, index) => (
                      <div
                        key={index}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 12,
                          padding: '9px 0',
                          borderBottom: '1px solid #2b352e',
                          fontSize: 11,
                        }}
                      >
                        <span>
                          {item.name ||
                            item.productName ||
                            item.serviceName ||
                            `Item #${item.serviceId || item.productId || item.id}`}{' '}
                          × {item.quantity || 1}
                        </span>
                        <strong style={{ color: '#d5b66f' }}>
                          {money(Number(item.price || 0) * Number(item.quantity || 1))}
                        </strong>
                      </div>
                    ))}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        marginTop: 13,
                        fontWeight: 900,
                      }}
                    >
                      <span>Submitted total</span>
                      <span style={{ color: '#d5b66f' }}>{money(recordTotal(selectedRecord))}</span>
                    </div>
                    {saleDataFor(selectedRecord)?.note && (
                      <p style={{ color: '#9aa79f', fontSize: 10, marginTop: 10 }}>
                        Note: {selectedRecord.saleData.note}
                      </p>
                    )}
                    {selectedRecord.status === 'pending' && (
                      <>
                        <label style={{ ...labelStyle, marginTop: 18 }}>
                          Rejection reason (required to reject)
                        </label>
                        <textarea
                          value={rejectionReason}
                          onChange={(e) => setRejectionReason(e.target.value)}
                          rows={3}
                          placeholder="Explain why this submission is being rejected"
                          style={{ ...fieldStyle, height: 'auto', padding: 12, resize: 'vertical' }}
                        />
                        <div style={{ display: 'flex', gap: 9, marginTop: 13 }}>
                          <button
                            disabled={submitting}
                            onClick={() => rejectRecord(selectedRecord)}
                            style={{
                              ...secondaryButton,
                              flex: 1,
                              borderColor: '#824b45',
                              color: '#e8a49b',
                            }}
                          >
                            REJECT
                          </button>
                          <button
                            disabled={submitting}
                            onClick={() => approveRecord(selectedRecord)}
                            style={{ ...goldButton, flex: 1, opacity: submitting ? 0.6 : 1 }}
                          >
                            APPROVE & POST SALE
                          </button>
                        </div>
                      </>
                    )}
                    {selectedRecord.status === 'rejected' && selectedRecord.rejectionReason && (
                      <p style={{ marginTop: 12, color: '#e8a49b', fontSize: 11 }}>
                        Reason: {selectedRecord.rejectionReason}
                      </p>
                    )}
                    {selectedRecord.status === 'approved' && (
                      <p style={{ marginTop: 12, color: '#79c99a', fontSize: 11 }}>
                        Approved and posted. Sale ID:{' '}
                        {selectedRecord.SaleId || 'See linked POS sale'}
                      </p>
                    )}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>

        <footer
          style={{
            padding: '12px 22px',
            borderTop: '1px solid #303b34',
            background: '#101713',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            color: '#7f8c83',
            fontSize: 9,
          }}
        >
          <span>SECURE WORKFLOW · OWNER CONTROLLED APPROVAL</span>
          <button onClick={onClose} style={secondaryButton}>
            CLOSE DRAWER
          </button>
        </footer>
      </aside>
    </div>
  )
}

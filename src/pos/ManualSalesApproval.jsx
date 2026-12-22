import React, { useCallback, useEffect, useMemo, useState } from 'react'
import axios from 'axios'

/**
 * IMVON - Manual Sales Approval Dashboard
 *
 * Additive dashboard page. It does not modify the existing POS checkout flow.
 *
 * Expected API:
 *   GET  {API_URL}api/v1/manual-sales?status=pending|processing|approved|rejected
 *   POST {API_URL}api/v1/manual-sales/:id/approve
 *   POST {API_URL}api/v1/manual-sales/:id/reject
 *
 * Props:
 *   API_URL: same API base used by the existing POS (e.g. https://api.example.com/)
 *   currentUser: authenticated user object; this page is intended for admin users only.
 */
const STATUS_OPTIONS = ['all', 'pending', 'processing', 'approved', 'rejected']

const money = (value) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 2,
  }).format(Number(value || 0))

const dateOnly = (value) => {
  if (!value) return '—'
  const raw = String(value).slice(0, 10)
  const parsed = new Date(`${raw}T00:00:00`)
  return Number.isNaN(parsed.getTime())
    ? raw
    : parsed.toLocaleDateString('en-NG', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
}

const dateTime = (value) => {
  if (!value) return '—'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime())
    ? '—'
    : parsed.toLocaleString('en-NG', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
}

const getSaleData = (record) => {
  const raw = record?.saleData

  if (!raw) return {}

  if (typeof raw === 'object') return raw

  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw)
    } catch (error) {
      console.error('Invalid manual sale data:', error)
      return {}
    }
  }

  return {}
}
const getItems = (record) =>
  Array.isArray(getSaleData(record).items) ? getSaleData(record).items : []
const getTotal = (record) => {
  const data = getSaleData(record)
  return Number(data.totalAmount ?? data.total ?? data.grandTotal ?? 0)
}
const getSubmitter = (record) =>
  record?.SubmittedBy?.fullname ||
  record?.SubmittedBy?.fullName ||
  record?.SubmittedBy?.name ||
  record?.submittedByName ||
  `User #${record?.submittedById ?? '—'}`

const getCustomer = (record) => {
  const data = getSaleData(record)
  return (
    data.customer?.fullname ||
    data.customer?.fullName ||
    data.customer?.name ||
    data.customerName ||
    (data.customerId ? `Customer #${data.customerId}` : 'Walk-in customer')
  )
}

const getItemName = (item) =>
  item?.name ||
  item?.serviceName ||
  item?.productName ||
  item?.Service?.name ||
  item?.Product?.name ||
  (item?.itemType === 'service'
    ? `Service #${item?.ServiceId ?? '—'}`
    : item?.itemType === 'product'
      ? `Product #${item?.ProductId ?? '—'}`
      : 'Sale item')

const normalizeApiUrl = (base) => `${String(base || '').replace(/\/+$/, '')}/`

export default function ManualSalesApprovalPage({currentUser }) {
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [selected, setSelected] = useState(null)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [actionBusy, setActionBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  const API_URL = import.meta.env.VITE_BACKEND_URL

  // Retrieve the authenticated user saved during login
  const storedUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || localStorage.getItem('imvon_user') || '{}')
    } catch (error) {
      return {}
    }
  })()

  // Use the supplied user, falling back to the stored login user
  const authenticatedUser = currentUser || storedUser

  const userRole =
    authenticatedUser?.role ?? authenticatedUser?.Role?.name ?? authenticatedUser?.roleName ?? ''

  const isAdmin =
    String(typeof userRole === 'object' ? userRole.name : userRole)
      .trim()
      .toLowerCase() === 'admin' || String(typeof userRole === 'object' ? userRole.name : userRole).trim().toLowerCase() === 'manager'
  const apiRoot = normalizeApiUrl(API_URL)

  const authConfig = useCallback(() => {
    const token = localStorage.getItem('token')
    return {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'Content-Type': 'application/json',
      },
    }
  }, [])

  const loadRecords = useCallback(
    async (quiet = false) => {
      if (!API_URL) {
        setError('API_URL was not provided to the Manual Sales Approval page.')
        setLoading(false)
        return
      }
      if (quiet) setRefreshing(true)
      else setLoading(true)
      setError('')
      try {
        // The current backend endpoint accepts one status per request.
        // Fetch each status and combine them so the dashboard can show all queues.
        const statuses = ['pending', 'processing', 'approved', 'rejected']
        const responses = await Promise.all(
          statuses.map((status) =>
            axios.get(`${apiRoot}api/v1/manual-sales`, {
              ...authConfig(),
              params: { status },
            }),
          ),
        )
        const merged = responses.flatMap((response) =>
          Array.isArray(response.data?.manualSales) ? response.data.manualSales : [],
        )
        const unique = Array.from(
          new Map(merged.map((record) => [String(record.id), record])).values(),
        )
        unique.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
        setRecords(unique)
      } catch (err) {
        setError(
          err?.response?.data?.message ||
            err?.message ||
            'Unable to load manual sales. Please refresh and try again.',
        )
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [API_URL, apiRoot, authConfig],
  )

  useEffect(() => {
    if (isAdmin) loadRecords()
  }, [isAdmin, loadRecords])

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase()
    return records.filter((record) => {
      const transactionDate = String(record.transactionDate || '').slice(0, 10)
      const statusMatch = statusFilter === 'all' || record.status === statusFilter
      const fromMatch = !fromDate || transactionDate >= fromDate
      const toMatch = !toDate || transactionDate <= toDate
      const searchable = [
        record.id,
        getSubmitter(record),
        getCustomer(record),
        record.status,
        record.transactionDate,
        getSaleData(record).paymentMethod,
        ...getItems(record).map(getItemName),
      ]
        .join(' ')
        .toLowerCase()
      return statusMatch && fromMatch && toMatch && (!query || searchable.includes(query))
    })
  }, [records, statusFilter, fromDate, toDate, search])

  const counts = useMemo(() => {
    const count = (status) => records.filter((record) => record.status === status).length
    return {
      all: records.length,
      pending: count('pending'),
      processing: count('processing'),
      approved: count('approved'),
      rejected: count('rejected'),
    }
  }, [records])

  const visibleValue = useMemo(
    () => filteredRecords.reduce((sum, record) => sum + getTotal(record), 0),
    [filteredRecords],
  )

  const clearFilters = () => {
    setSearch('')
    setFromDate('')
    setToDate('')
    setStatusFilter('all')
  }

  const approveRecord = async (record) => {
    if (!record?.id || actionBusy) return
    const confirmed = window.confirm(
      `Approve manual sale #${record.id}?\n\nThis will post it into official POS sales and trigger the existing sale processing logic.`,
    )
    if (!confirmed) return
    setActionBusy(true)
    setError('')
    try {
      await axios.post(`${apiRoot}api/v1/manual-sales/${record.id}/approve`, {}, authConfig())
      setNotice({ type: 'success', text: `Manual sale #${record.id} approved successfully.` })
      setSelected(null)
      await loadRecords(true)
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Approval failed.')
    } finally {
      setActionBusy(false)
    }
  }

  const rejectRecord = async () => {
    if (!rejectTarget?.id || !rejectionReason.trim() || actionBusy) return
    setActionBusy(true)
    setError('')
    try {
      await axios.post(
        `${apiRoot}api/v1/manual-sales/${rejectTarget.id}/reject`,
        { rejectionReason: rejectionReason.trim() },
        authConfig(),
      )
      setNotice({ type: 'success', text: `Manual sale #${rejectTarget.id} rejected.` })
      setRejectTarget(null)
      setRejectionReason('')
      if (String(selected?.id) === String(rejectTarget.id)) setSelected(null)
      await loadRecords(true)
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Rejection failed.')
    } finally {
      setActionBusy(false)
    }
  }

  useEffect(() => {
    if (!notice) return undefined
    const timer = window.setTimeout(() => setNotice(null), 4200)
    return () => window.clearTimeout(timer)
  }, [notice])

  if (!isAdmin) {
    return (
      <div className="msa-page">
        <style>{styles}</style>
        <div className="msa-denied">
          <div className="msa-lock">⌑</div>
          <h2>Management access required</h2>
          <p>Only management (admin or manager) can review, approve, or reject manual sales.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="msa-page">
      <style>{styles}</style>
      <div className="msa-shell">
        <header className="msa-header">
          <div>
            <div className="msa-eyebrow">
              <span className="msa-eyebrow-dot" /> IMVON CONTROL CENTRE
            </div>
            <h1>
              Manual Sales <em>Approval</em>
            </h1>
            <p className="msa-subtitle">
              Review historical sales submissions and control what enters your official records.
            </p>
          </div>
          <button
            className="msa-refresh"
            onClick={() => loadRecords(true)}
            disabled={refreshing || loading}
          >
            <span className={refreshing ? 'msa-spin' : ''}>↻</span>{' '}
            {refreshing ? 'Refreshing' : 'Refresh'}
          </button>
        </header>

        {notice && <div className={`msa-notice ${notice.type}`}>{notice.text}</div>}
        {error && (
          <div className="msa-error">
            <strong>Attention</strong>
            <span>{error}</span>
            <button onClick={() => setError('')}>×</button>
          </div>
        )}

        <section className="msa-stat-grid">
          <StatCard label="All submissions" value={counts.all} icon="▤" tone="neutral" />
          <StatCard label="Awaiting review" value={counts.pending} icon="◷" tone="gold" />
          <StatCard label="Processing" value={counts.processing} icon="↻" tone="blue" />
          <StatCard label="Approved" value={counts.approved} icon="✓" tone="green" />
          <StatCard label="Rejected" value={counts.rejected} icon="×" tone="red" />
        </section>

        <section className="msa-panel">
          <div className="msa-panel-head">
            <div>
              <div className="msa-section-kicker">SUBMISSION REGISTER</div>
              <h2>Sales review queue</h2>
              <p>Filter by the actual transaction date, not the date the staff submitted it.</p>
            </div>
            <div className="msa-total-box">
              <span>Filtered transaction value</span>
              <strong>{money(visibleValue)}</strong>
            </div>
          </div>

          <div className="msa-filters">
            <label className="msa-search">
              <span>⌕</span>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, staff, customer or item..."
              />
            </label>
            <label className="msa-field">
              <span>FROM DATE</span>
              <input
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </label>
            <label className="msa-field">
              <span>TO DATE</span>
              <input
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => setToDate(e.target.value)}
              />
            </label>
            <button className="msa-clear" onClick={clearFilters}>
              Clear filters
            </button>
          </div>

          <div className="msa-tabs" role="tablist" aria-label="Filter submissions by status">
            {STATUS_OPTIONS.map((status) => (
              <button
                key={status}
                className={statusFilter === status ? 'active' : ''}
                onClick={() => setStatusFilter(status)}
                role="tab"
                aria-selected={statusFilter === status}
              >
                {status === 'all' ? 'All records' : status[0].toUpperCase() + status.slice(1)}
                <span>{counts[status]}</span>
              </button>
            ))}
          </div>

          <div className="msa-table-wrap">
            {loading ? (
              <div className="msa-empty">
                <div className="msa-loader" />
                <strong>Loading approval register</strong>
                <span>Retrieving manual sales submissions...</span>
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="msa-empty">
                <div className="msa-empty-icon">◇</div>
                <strong>No submissions found</strong>
                <span>Try adjusting your date range or filters.</span>
              </div>
            ) : (
              <table className="msa-table">
                <thead>
                  <tr>
                    <th>REFERENCE</th>
                    <th>SUBMITTED BY</th>
                    <th>TRANSACTION DATE</th>
                    <th>SUBMITTED ON</th>
                    <th>ITEMS</th>
                    <th>AMOUNT</th>
                    <th>STATUS</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {filteredRecords.map((record) => (
                    <tr key={record.id} onClick={() => setSelected(record)}>
                      <td>
                        <span className="msa-ref">MS-{String(record.id).padStart(5, '0')}</span>
                      </td>
                      <td>
                        <strong>{getSubmitter(record)}</strong>
                        <small>{getCustomer(record)}</small>
                      </td>
                      <td>{dateOnly(record.transactionDate)}</td>
                      <td>{dateTime(record.createdAt)}</td>
                      <td>
                        {getItems(record).length} item{getItems(record).length === 1 ? '' : 's'}
                      </td>
                      <td className="msa-amount">{money(getTotal(record))}</td>
                      <td>
                        <StatusPill status={record.status} />
                      </td>
                      <td>
                        <button
                          className="msa-view"
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelected(record)
                          }}
                        >
                          Review <span>↗</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div className="msa-table-foot">
            <span>
              Showing <strong>{filteredRecords.length}</strong> of <strong>{records.length}</strong>{' '}
              submissions
            </span>
            <span>All amounts in Nigerian Naira (₦)</span>
          </div>
        </section>
        <footer className="msa-footer">
          <span>IMVON · SALES GOVERNANCE</span>
          <span>Administrative access only</span>
        </footer>
      </div>

      {selected && (
        <div
          className="msa-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelected(null)
          }}
        >
          <aside className="msa-detail">
            <div className="msa-detail-head">
              <div>
                <div className="msa-section-kicker">MANUAL SALE REVIEW</div>
                <h2>MS-{String(selected.id).padStart(5, '0')}</h2>
              </div>
              <button className="msa-close" onClick={() => setSelected(null)}>
                ×
              </button>
            </div>
            <div className="msa-detail-scroll">
              <div className="msa-detail-status">
                <StatusPill status={selected.status} />
                <span>Submitted {dateTime(selected.createdAt)}</span>
              </div>
              <div className="msa-detail-total">
                <span>Submitted transaction value</span>
                <strong>{money(getTotal(selected))}</strong>
                <small>Transaction date: {dateOnly(selected.transactionDate)}</small>
              </div>
              <div className="msa-detail-grid">
                <Info label="Submitted by" value={getSubmitter(selected)} />
                <Info label="Customer" value={getCustomer(selected)} />
                <Info label="Payment method" value={getSaleData(selected).paymentMethod || '—'} />
                <Info label="Service type" value={getSaleData(selected).serviceType || '—'} />
                <Info label="Entry reason" value={({system_downtime:'System / VPS downtime',network_failure:'Internet / network failure',pos_error:'POS system error',other:'Other operational reason'})[getSaleData(selected).entryReason] || '—'} />
                <Info
                  label="Approved by"
                  value={selected.ApprovedBy?.fullname || selected.approvedById || '—'}
                />
                <Info label="Approved at" value={dateTime(selected.approvedAt)} />
                <Info
                  label="Rejected by"
                  value={selected.RejectedBy?.fullname || selected.rejectedById || '—'}
                />
                <Info label="Rejected at" value={dateTime(selected.rejectedAt)} />
              </div>
              <div className="msa-detail-section">
                <h3>
                  Sale breakdown <span>{getItems(selected).length} items</span>
                </h3>
                {getItems(selected).map((item, index) => (
                  <div className="msa-item" key={`${item.id || index}-${index}`}>
                    <div>
                      <strong>{getItemName(item)}</strong>
                      <small>
                        {item.itemType || item.type || 'Item'} · Qty {item.quantity ?? 1}
                      </small>
                    </div>
                    <strong>
                      {money(item.subtotal ?? Number(item.price || 0) * Number(item.quantity || 1))}
                    </strong>
                  </div>
                ))}
              </div>
              <div className="msa-breakdown">
                <div>
                  <span>Subtotal</span>
                  <strong>{money(getSaleData(selected).subtotal)}</strong>
                </div>
                <div>
                  <span>Discount</span>
                  <strong>− {money(getSaleData(selected).discount)}</strong>
                </div>
                <div className="grand">
                  <span>Total</span>
                  <strong>{money(getTotal(selected))}</strong>
                </div>
              </div>
              {selected.rejectionReason && (
                <div className="msa-reason">
                  <strong>Rejection reason</strong>
                  <p>{selected.rejectionReason}</p>
                </div>
              )}
              {selected.linkedSaleId && (
                <div className="msa-linked">Official sale created · Sale #{selected.linkedSaleId}</div>
              )}
            </div>
            {selected.status === 'pending' && (
              <div className="msa-detail-actions">
                <button
                  className="msa-reject-btn"
                  onClick={() => {
                    setRejectTarget(selected)
                    setRejectionReason('')
                  }}
                >
                  Reject submission
                </button>
                <button
                  className="msa-approve-btn"
                  disabled={actionBusy}
                  onClick={() => approveRecord(selected)}
                >
                  {actionBusy ? 'Processing...' : 'Approve & post sale'}
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {rejectTarget && (
        <div
          className="msa-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !actionBusy) setRejectTarget(null)
          }}
        >
          <div className="msa-reject-modal">
            <div className="msa-section-kicker">ADMIN DECISION</div>
            <h2>Reject manual sale</h2>
            <p>Provide a clear reason. This will be saved to the submission's audit record.</p>
            <textarea
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Enter the reason for rejection..."
              rows={4}
            />
            <div className="msa-modal-actions">
              <button
                className="msa-cancel"
                disabled={actionBusy}
                onClick={() => setRejectTarget(null)}
              >
                Cancel
              </button>
              <button
                className="msa-reject-btn"
                disabled={!rejectionReason.trim() || actionBusy}
                onClick={rejectRecord}
              >
                {actionBusy ? 'Submitting...' : 'Confirm rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function StatCard({ label, value, icon, tone }) {
  return (
    <div className="msa-stat-card">
      <div className={`msa-stat-icon ${tone}`}>{icon}</div>
      <div>
        <span>{label}</span>
        <strong>{value.toLocaleString('en-NG')}</strong>
      </div>
    </div>
  )
}
function StatusPill({ status }) {
  const value = String(status || 'unknown').toLowerCase()
  return <span className={`msa-status ${value}`}>{value}</span>
}
function Info({ label, value }) {
  return (
    <div className="msa-info">
      <span>{label}</span>
      <strong>{value || '—'}</strong>
    </div>
  )
}

const styles = `
.msa-page{min-height:100%;background:#07130f;color:#e9eee9;padding:28px 24px 22px;font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.msa-shell{max-width:1600px;margin:0 auto}
.msa-header{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;margin-bottom:27px}
.msa-eyebrow,.msa-section-kicker{font-size:10px;letter-spacing:2px;font-weight:800;color:#a9b9ae}
.msa-eyebrow{display:flex;align-items:center;gap:9px;margin-bottom:12px}
.msa-eyebrow-dot{width:7px;height:7px;border-radius:50%;background:#c6a66a;box-shadow:0 0 12px #c6a66a88}
.msa-header h1{font-size:clamp(27px,3vw,39px);letter-spacing:-1.4px;line-height:1.1;margin:0;font-weight:750;color:#f4f5ef}
.msa-header h1 em{font-style:normal;color:#cbb27e}
.msa-subtitle{color:#8fa096;font-size:13px;margin:10px 0 0}
.msa-refresh{background:#12251c;border:1px solid #294637;color:#dce8dd;padding:11px 16px;border-radius:10px;font-weight:700;font-size:12px;cursor:pointer}
.msa-refresh span{font-size:17px;margin-right:6px;color:#d2b77e;display:inline-block}.msa-refresh:disabled{opacity:.55;cursor:wait}.msa-spin{animation:msa-rotate 1s linear infinite}@keyframes msa-rotate{to{transform:rotate(360deg)}}
.msa-notice,.msa-error{padding:12px 15px;border-radius:10px;margin-bottom:16px;font-size:13px}.msa-notice.success{background:#102c20;border:1px solid #286244;color:#bde7c9}.msa-error{display:flex;gap:12px;align-items:center;background:#351b1b;border:1px solid #713b3b;color:#f0c1b9}.msa-error strong{color:#ffaaa0}.msa-error button{margin-left:auto;background:none;border:0;color:inherit;font-size:20px;cursor:pointer}
.msa-stat-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:13px;margin-bottom:22px}
.msa-stat-card{display:flex;align-items:center;gap:13px;padding:17px 16px;background:linear-gradient(145deg,#102219,#0b1913);border:1px solid #20392c;border-radius:13px;min-width:0;box-shadow:0 8px 25px #00000015}
.msa-stat-icon{width:38px;height:38px;display:grid;place-items:center;border-radius:11px;font-size:18px;flex:0 0 auto;background:#1b3025;color:#cdb57f}.msa-stat-icon.gold{background:#332b1c;color:#e2c17d}.msa-stat-icon.blue{background:#1a2c37;color:#8ac2dc}.msa-stat-icon.green{background:#183326;color:#8bd0a1}.msa-stat-icon.red{background:#352020;color:#e5a09a}
.msa-stat-card span{display:block;color:#91a198;font-size:11px;margin-bottom:5px}.msa-stat-card strong{font-size:24px;line-height:1;color:#f0f3ed;font-weight:750}
.msa-panel{background:#0b1913;border:1px solid #20382b;border-radius:16px;overflow:hidden;box-shadow:0 18px 50px #00000020}
.msa-panel-head{display:flex;justify-content:space-between;align-items:center;gap:20px;padding:23px 24px 18px}.msa-panel-head h2{font-size:19px;margin:7px 0 5px;color:#f1f4ed;letter-spacing:-.3px}.msa-panel-head p{font-size:12px;color:#8fa096;margin:0}
.msa-total-box{text-align:right;padding:10px 14px;border:1px solid #344331;border-radius:10px;background:#101f17}.msa-total-box span{display:block;color:#9aa99e;font-size:10px;margin-bottom:5px}.msa-total-box strong{color:#d9c18d;font-size:17px}
.msa-filters{display:flex;align-items:flex-end;gap:11px;padding:0 24px 17px;flex-wrap:wrap}
.msa-search{height:40px;display:flex;align-items:center;gap:9px;padding:0 12px;border:1px solid #2a4134;background:#08140f;border-radius:9px;flex:1 1 260px;min-width:220px}.msa-search span{font-size:21px;color:#c5ab73}.msa-search input{background:none;border:0;outline:0;color:#edf2eb;width:100%;font-size:12px}.msa-search input::placeholder{color:#66786c}
.msa-field{display:flex;flex-direction:column;gap:5px}.msa-field span{font-size:9px;letter-spacing:1.3px;color:#9eac9f;font-weight:800}.msa-field input{height:40px;min-width:145px;border:1px solid #2a4134;background:#08140f;color:#dfe9df;border-radius:9px;padding:0 10px;font-size:12px;color-scheme:dark}
.msa-clear{height:40px;border:1px solid #354a3d;background:transparent;color:#c4d0c5;border-radius:9px;padding:0 13px;font-size:11px;font-weight:700;cursor:pointer}.msa-clear:hover{border-color:#c4a96f;color:#e5ce9c}
.msa-tabs{display:flex;gap:5px;padding:0 24px;border-bottom:1px solid #20382b;overflow-x:auto}.msa-tabs button{display:flex;align-items:center;gap:8px;white-space:nowrap;padding:12px 13px;background:none;border:0;border-bottom:2px solid transparent;color:#8fa096;font-size:11px;font-weight:700;cursor:pointer;text-transform:capitalize}.msa-tabs button.active{color:#e7d09d;border-bottom-color:#c4a66d}.msa-tabs button span{font-size:10px;padding:2px 6px;border-radius:20px;background:#1b2b21;color:#aebcb0}
.msa-table-wrap{overflow-x:auto;min-height:245px}.msa-table{width:100%;border-collapse:collapse;min-width:900px}.msa-table th{text-align:left;font-size:9px;letter-spacing:1.15px;color:#718478;font-weight:800;padding:14px 16px;background:#0a1711;border-bottom:1px solid #20382b;white-space:nowrap}.msa-table th:first-child,.msa-table td:first-child{padding-left:24px}.msa-table td{padding:15px 16px;border-bottom:1px solid #1a3024;font-size:11px;color:#c1cdc3;white-space:nowrap}.msa-table tbody tr{cursor:pointer;transition:background .15s}.msa-table tbody tr:hover{background:#11251a}.msa-table td strong{display:block;color:#e7ede6;font-size:11px}.msa-table td small{display:block;color:#788c7d;font-size:10px;margin-top:4px}.msa-ref{color:#d4bc83;font-weight:800;letter-spacing:.4px}.msa-amount{font-weight:800;color:#f0e5c9!important}.msa-status{display:inline-flex;padding:5px 9px;border-radius:30px;font-size:9px;font-weight:800;text-transform:capitalize;letter-spacing:.3px;background:#202a23;color:#b8c5bb}.msa-status.pending{background:#3a301d;color:#e7c77e}.msa-status.processing{background:#1c303a;color:#9ccfe2}.msa-status.approved{background:#193629;color:#9bd6ad}.msa-status.rejected{background:#3a2221;color:#e4a39c}
.msa-view{border:1px solid #344b3b;background:#14271c;color:#d5c18e;border-radius:7px;padding:7px 10px;font-size:10px;font-weight:800;cursor:pointer}.msa-view span{margin-left:4px}
.msa-table-foot{display:flex;justify-content:space-between;gap:10px;padding:13px 24px;color:#718478;font-size:10px}.msa-table-foot strong{color:#c5d1c6}
.msa-empty{min-height:245px;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:8px;color:#819387}.msa-empty strong{font-size:13px;color:#d7e1d8}.msa-empty span{font-size:11px}.msa-empty-icon{font-size:28px;color:#c9ad72}.msa-loader{width:24px;height:24px;border:2px solid #30483a;border-top-color:#c7ad76;border-radius:50%;animation:msa-rotate .8s linear infinite}
.msa-footer{display:flex;justify-content:space-between;padding:16px 2px;color:#5f7467;font-size:9px;letter-spacing:1.4px;font-weight:800}
.msa-overlay,.msa-modal-backdrop{position:fixed;inset:0;background:#020805b8;backdrop-filter:blur(5px);z-index:1055;display:flex;justify-content:flex-end}.msa-detail{width:min(570px,100%);height:100%;background:#0b1913;border-left:1px solid #3a4b37;box-shadow:-25px 0 80px #0008;display:flex;flex-direction:column;animation:msa-slide .22s ease-out}@keyframes msa-slide{from{transform:translateX(35px);opacity:.5}to{transform:translateX(0);opacity:1}}
.msa-detail-head{display:flex;justify-content:space-between;align-items:center;padding:23px 25px;border-bottom:1px solid #22382b}.msa-detail-head h2{font-size:22px;color:#e7d09d;margin:7px 0 0}.msa-close{width:34px;height:34px;border-radius:9px;border:1px solid #33483a;background:#14251b;color:#d8e1d8;font-size:22px;cursor:pointer}
.msa-detail-scroll{overflow:auto;padding:20px 25px;flex:1}.msa-detail-status{display:flex;align-items:center;gap:12px;color:#829387;font-size:10px}.msa-detail-total{margin:18px 0;padding:18px;border:1px solid #3b4936;border-radius:12px;background:linear-gradient(130deg,#1a2c1e,#111f17)}.msa-detail-total span,.msa-detail-total small{display:block;color:#9aa99a;font-size:10px}.msa-detail-total strong{display:block;color:#e5d09b;font-size:27px;margin:5px 0}.msa-detail-total small{margin-top:7px}
.msa-detail-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;padding:4px 0 20px;border-bottom:1px solid #20382b}.msa-info span{display:block;color:#7f9184;font-size:9px;text-transform:uppercase;letter-spacing:.8px;margin-bottom:5px}.msa-info strong{font-size:11px;color:#e0e8df;font-weight:650;overflow-wrap:anywhere}
.msa-detail-section{padding:20px 0 8px}.msa-detail-section h3{display:flex;justify-content:space-between;color:#e5ece4;font-size:13px;margin:0 0 12px}.msa-detail-section h3 span{color:#819387;font-size:10px;font-weight:500}.msa-item{display:flex;justify-content:space-between;gap:15px;padding:12px 0;border-bottom:1px solid #1c3024}.msa-item strong{color:#e2e9e1;font-size:11px}.msa-item small{display:block;color:#7e9083;font-size:10px;margin-top:5px}.msa-breakdown{padding:13px 0}.msa-breakdown div{display:flex;justify-content:space-between;padding:7px 0;color:#91a094;font-size:11px}.msa-breakdown strong{color:#dce5dc}.msa-breakdown .grand{border-top:1px solid #344637;margin-top:6px;padding-top:13px;color:#e4d09e;font-weight:800}.msa-breakdown .grand strong{color:#e4d09e;font-size:16px}
.msa-reason{padding:13px;border-radius:9px;background:#301e1d;border:1px solid #5b3430}.msa-reason strong{font-size:10px;color:#e8aaa1}.msa-reason p{font-size:11px;color:#d7b7b1;margin:7px 0 0;white-space:pre-wrap}.msa-linked{padding:12px;background:#173325;border:1px solid #2b6141;border-radius:9px;color:#a9dbb8;font-size:11px}
.msa-detail-actions{display:flex;gap:10px;padding:17px 22px;border-top:1px solid #263b2c;background:#0d1b14}.msa-approve-btn,.msa-reject-btn,.msa-cancel{border-radius:9px;padding:12px 15px;font-size:11px;font-weight:800;cursor:pointer}.msa-approve-btn{flex:1;background:linear-gradient(135deg,#cdb47c,#a88b51);border:1px solid #d6c08e;color:#142017}.msa-reject-btn{background:#321f1e;border:1px solid #68403a;color:#e6aaa1}.msa-approve-btn:disabled,.msa-reject-btn:disabled,.msa-cancel:disabled{opacity:.5;cursor:not-allowed}
.msa-modal-backdrop{justify-content:center;align-items:center;padding:20px;z-index:1060}.msa-reject-modal{width:min(440px,100%);background:#0d1b14;border:1px solid #3b4b39;border-radius:15px;padding:25px;box-shadow:0 25px 90px #0009}.msa-reject-modal h2{color:#f0f1e9;font-size:20px;margin:9px 0}.msa-reject-modal p{color:#91a094;font-size:12px;line-height:1.6}.msa-reject-modal textarea{width:100%;resize:vertical;background:#08140f;border:1px solid #354a3b;border-radius:9px;padding:12px;color:#e7eee7;font:12px inherit;outline:none}.msa-reject-modal textarea:focus{border-color:#c2a66f}.msa-modal-actions{display:flex;justify-content:flex-end;gap:9px;margin-top:15px}.msa-cancel{background:transparent;border:1px solid #394c3d;color:#c5d1c6}
.msa-denied{max-width:480px;margin:12vh auto;padding:40px;text-align:center;background:#0d1b14;border:1px solid #294132;border-radius:16px}.msa-lock{font-size:35px;color:#cbb27e}.msa-denied h2{color:#edf1e9;font-size:20px}.msa-denied p{color:#8fa096;font-size:13px}
@media(max-width:1000px){.msa-stat-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.msa-panel-head{align-items:flex-start}.msa-total-box{min-width:180px}}
@media(max-width:650px){.msa-page{padding:18px 12px}.msa-header{align-items:flex-start;flex-direction:column}.msa-refresh{align-self:flex-end}.msa-stat-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.msa-stat-card{padding:13px 10px;gap:9px}.msa-stat-icon{width:32px;height:32px}.msa-stat-card strong{font-size:20px}.msa-stat-card span{font-size:10px}.msa-panel-head{padding:18px 15px;flex-direction:column}.msa-total-box{text-align:left;width:100%}.msa-filters{padding:0 15px 15px}.msa-tabs{padding:0 12px}.msa-table-foot{padding:12px 15px;flex-direction:column}.msa-footer{font-size:8px}.msa-detail-head,.msa-detail-scroll{padding-left:17px;padding-right:17px}.msa-detail-actions{padding:13px}.msa-detail-grid{gap:12px}}
`

import {
  CCard,
  CCardBody,
  CCardHeader,
  CButton,
  CTable,
  CTableHead,
  CTableRow,
  CTableHeaderCell,
  CTableBody,
  CTableDataCell,
  CBadge,
  CFormInput,
  CFormSelect,
  CRow,
  CCol,
  CSpinner,
  CAlert,
  CModal,
  CModalHeader,
  CModalTitle,
  CModalBody,
  CModalFooter,
  CFormTextarea,
} from '@coreui/react'

import { useCallback, useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import Swal from 'sweetalert2'
import './StaffPenalties.css'

const StaffPenalties = () => {
  const API_URL = import.meta.env.VITE_BACKEND_URL || ''

  // --------------------------------------------------
  // API CONFIGURATION
  // --------------------------------------------------

  const apiBase = `${API_URL.replace(/\/+$/, '')}/api/staff-penalties`

  const getAuthConfig = () => ({
    headers: {
      Authorization: `Bearer ${localStorage.getItem('token')}`,
    },
  })

  // --------------------------------------------------
  // STATE
  // --------------------------------------------------

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState('')

  const [penalties, setPenalties] = useState([])
  const [selectedPenalty, setSelectedPenalty] = useState(null)
  const [visible, setVisible] = useState(false)

  const [actionReason, setActionReason] = useState('')
  const [currentAction, setCurrentAction] = useState('')

  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState('20')

  const [filters, setFilters] = useState({
    search: '',
    staffId: '',
    status: '',
    penaltyType: '',
    deductionSource: '',
    startDate: '',
    endDate: '',
    sortBy: 'newest',
  })

  // --------------------------------------------------
  // HELPERS
  // --------------------------------------------------

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      minimumFractionDigits: 2,
    }).format(Number(amount || 0))
  }

  const getStaffName = (penalty) => {
    const user = penalty?.staff?.User || penalty?.staff?.user

    const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim()

    return (
      fullName ||
      user?.name ||
      penalty?.staff?.name ||
      penalty?.staffName ||
      `Staff #${penalty?.StaffId || 'Unknown'}`
    )
  }

  const getStaffPosition = (penalty) => {
    return penalty?.staff?.position || penalty?.staff?.jobTitle || penalty?.position || ''
  }

  const getPenaltyAmount = (penalty) => {
    return Number(penalty?.penaltyAmount || 0)
  }

  const getPenaltyTypeLabel = (type) => {
    const labels = {
      late: 'Late Arrival',
      absent: 'Absence',
      overtime: 'Overtime',
      movement_overstay: 'Movement Overstay',
      early_clockout: 'Early Clock-out',
    }

    return labels[type] || type || 'Unknown'
  }

  const getStatusBadge = (status) => {
    const colors = {
      pending: 'warning',
      approved: 'success',
      deducted: 'info',
      waived: 'secondary',
    }

    return (
      <CBadge color={colors[status] || 'secondary'}>
        {String(status || 'unknown')
          .replace('_', ' ')
          .toUpperCase()}
      </CBadge>
    )
  }

  const formatDate = (date) => {
    if (!date) return '--'

    const parsedDate = new Date(date)

    if (Number.isNaN(parsedDate.getTime())) return '--'

    return parsedDate.toLocaleDateString('en-NG', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  }

  const getPenaltyDate = (penalty) => {
    return penalty?.penaltyDate || penalty?.createdAt || null
  }

  const getDateOnly = (date) => {
    if (!date) return ''

    const parsedDate = new Date(date)

    if (Number.isNaN(parsedDate.getTime())) return ''

    const year = parsedDate.getFullYear()
    const month = String(parsedDate.getMonth() + 1).padStart(2, '0')
    const day = String(parsedDate.getDate()).padStart(2, '0')

    return `${year}-${month}-${day}`
  }

  // --------------------------------------------------
  // FETCH PENALTIES
  // --------------------------------------------------

  const getPenalties = useCallback(
    async (showLoader = true) => {
      try {
        if (showLoader) {
          setLoading(true)
        } else {
          setRefreshing(true)
        }

        setError('')

        const response = await axios.get(apiBase, getAuthConfig())

        // Actual controller response:
        // { success: true, count: number, data: [...] }

        const records = Array.isArray(response.data?.data) ? response.data.data : []

        setPenalties(records)
      } catch (err) {
        console.error('GET STAFF PENALTIES ERROR:', err)

        setError(err.response?.data?.message || err.message || 'Unable to load staff penalties.')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [apiBase],
  )

  useEffect(() => {
    getPenalties()
  }, [getPenalties])

  // --------------------------------------------------
  // STAFF OPTIONS
  // --------------------------------------------------

  const staffOptions = useMemo(() => {
    const staffMap = new Map()

    penalties.forEach((penalty) => {
      const staffId = String(penalty.StaffId || penalty.staff?.id || '')

      if (!staffId) return

      if (!staffMap.has(staffId)) {
        staffMap.set(staffId, {
          id: staffId,
          name: getStaffName(penalty),
        })
      }
    })

    return Array.from(staffMap.values()).sort((a, b) => a.name.localeCompare(b.name))
  }, [penalties])

  // --------------------------------------------------
  // FILTER HANDLING
  // --------------------------------------------------

  const handleFilterChange = (e) => {
    const { name, value } = e.target

    setFilters((previous) => ({
      ...previous,
      [name]: value,
    }))

    setCurrentPage(1)
  }

  const clearFilters = () => {
    setFilters({
      search: '',
      staffId: '',
      status: '',
      penaltyType: '',
      deductionSource: '',
      startDate: '',
      endDate: '',
      sortBy: 'newest',
    })

    setCurrentPage(1)
  }

  // --------------------------------------------------
  // FILTERED RECORDS
  // --------------------------------------------------

  const filteredPenalties = useMemo(() => {
    let result = [...penalties]

    const searchTerm = filters.search.trim().toLowerCase()

    if (searchTerm) {
      result = result.filter((penalty) => {
        const staffName = getStaffName(penalty).toLowerCase()
        const staffId = String(penalty.StaffId || '').toLowerCase()
        const reason = String(penalty.reason || '').toLowerCase()
        const type = getPenaltyTypeLabel(penalty.penaltyType).toLowerCase()

        const email = String((penalty.staff?.User || penalty.staff?.user)?.email || '').toLowerCase()

        const phone = String((penalty.staff?.User || penalty.staff?.user)?.phone || '').toLowerCase()

        return (
          staffName.includes(searchTerm) ||
          staffId.includes(searchTerm) ||
          reason.includes(searchTerm) ||
          type.includes(searchTerm) ||
          email.includes(searchTerm) ||
          phone.includes(searchTerm)
        )
      })
    }

    if (filters.staffId) {
      result = result.filter(
        (penalty) => String(penalty.StaffId || penalty.staff?.id) === filters.staffId,
      )
    }

    if (filters.status) {
      result = result.filter((penalty) => penalty.status === filters.status)
    }

    if (filters.penaltyType) {
      result = result.filter((penalty) => penalty.penaltyType === filters.penaltyType)
    }

    if (filters.deductionSource) {
      result = result.filter((penalty) => penalty.deductionSource === filters.deductionSource)
    }

    if (filters.startDate) {
      result = result.filter((penalty) => {
        const date = getDateOnly(getPenaltyDate(penalty))
        return date && date >= filters.startDate
      })
    }

    if (filters.endDate) {
      result = result.filter((penalty) => {
        const date = getDateOnly(getPenaltyDate(penalty))
        return date && date <= filters.endDate
      })
    }

    switch (filters.sortBy) {
      case 'oldest':
        result.sort((a, b) => new Date(getPenaltyDate(a) || 0) - new Date(getPenaltyDate(b) || 0))
        break

      case 'highest':
        result.sort((a, b) => getPenaltyAmount(b) - getPenaltyAmount(a))
        break

      case 'lowest':
        result.sort((a, b) => getPenaltyAmount(a) - getPenaltyAmount(b))
        break

      case 'newest':
      default:
        result.sort((a, b) => new Date(getPenaltyDate(b) || 0) - new Date(getPenaltyDate(a) || 0))
    }

    return result
  }, [penalties, filters])

  // --------------------------------------------------
  // KPI CALCULATIONS
  // --------------------------------------------------

  const kpis = useMemo(() => {
    const totalRecords = filteredPenalties.length

    const totalAmount = filteredPenalties.reduce(
      (sum, penalty) => sum + getPenaltyAmount(penalty),
      0,
    )

    const pendingRecords = filteredPenalties.filter((penalty) => penalty.status === 'pending')

    const approvedRecords = filteredPenalties.filter((penalty) => penalty.status === 'approved')

    const deductedRecords = filteredPenalties.filter((penalty) => penalty.status === 'deducted')

    const waivedRecords = filteredPenalties.filter((penalty) => penalty.status === 'waived')

    const pendingAmount = pendingRecords.reduce(
      (sum, penalty) => sum + getPenaltyAmount(penalty),
      0,
    )

    const approvedAmount = approvedRecords.reduce(
      (sum, penalty) => sum + getPenaltyAmount(penalty),
      0,
    )

    const deductedAmount = filteredPenalties.reduce(
      (sum, penalty) => sum + Number(penalty.deductedAmount || (penalty.status === 'deducted' ? penalty.penaltyAmount : 0) || 0),
      0,
    )

    const waivedAmount = waivedRecords.reduce((sum, penalty) => sum + getPenaltyAmount(penalty), 0)

    return {
      totalRecords,
      totalAmount,
      pendingCount: pendingRecords.length,
      pendingAmount,
      approvedCount: approvedRecords.length,
      approvedAmount,
      deductedCount: deductedRecords.length,
      deductedAmount,
      waivedCount: waivedRecords.length,
      waivedAmount,
    }
  }, [filteredPenalties])

  // --------------------------------------------------
  // PAGINATION
  // --------------------------------------------------

  const pageSize = Number(itemsPerPage)

  const totalPages = Math.max(1, Math.ceil(filteredPenalties.length / pageSize))

  const safePage = Math.min(currentPage, totalPages)

  const paginatedPenalties = filteredPenalties.slice((safePage - 1) * pageSize, safePage * pageSize)

  const firstRecord = filteredPenalties.length === 0 ? 0 : (safePage - 1) * pageSize + 1

  const lastRecord = Math.min(safePage * pageSize, filteredPenalties.length)

  // --------------------------------------------------
  // ACTION MODAL
  // --------------------------------------------------

  const openActionModal = (penalty, action) => {
    setSelectedPenalty(penalty)
    setCurrentAction(action)
    setActionReason('')
    setVisible(true)
  }

  // --------------------------------------------------
  // PENALTY ACTIONS
  // --------------------------------------------------

  const performAction = async () => {
    if (!selectedPenalty || !currentAction) return

    const actionConfig = {
      approve: {
        endpoint: 'approve',
        method: 'patch',
        confirmation: 'approve this penalty',
      },
      waive: {
        endpoint: 'waive',
        method: 'patch',
        confirmation: 'waive this penalty',
      },
      deduct: {
        endpoint: 'deduct',
        method: 'patch',
        confirmation: 'mark this penalty as deducted',
      },
    }

    const config = actionConfig[currentAction]

    if (!config) return

    if (currentAction === 'approve' && selectedPenalty.status !== 'pending') {
      Swal.fire('Not Allowed', 'Only pending penalties can be approved.', 'warning')
      return
    }

    if (currentAction === 'deduct' && selectedPenalty.status !== 'approved') {
      Swal.fire('Not Allowed', 'Only approved penalties can be marked as deducted.', 'warning')
      return
    }

    if (currentAction === 'waive' && selectedPenalty.status === 'deducted') {
      Swal.fire('Not Allowed', 'A deducted penalty cannot be waived.', 'warning')
      return
    }

    const confirmation = await Swal.fire({
      title: 'Confirm Action',
      text: `Are you sure you want to ${config.confirmation}?`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Continue',
      cancelButtonText: 'Cancel',
    })

    if (!confirmation.isConfirmed) return

    try {
      setProcessing(true)

      // The current controller does not accept an action reason
      // for approve, waive or deduct. Do not send unsupported fields.

      await axios[config.method](
        `${apiBase}/${selectedPenalty.id}/${config.endpoint}`,
        {},
        getAuthConfig(),
      )

      setVisible(false)
      setSelectedPenalty(null)

      await getPenalties(false)

      Swal.fire({
        icon: 'success',
        title: 'Success',
        text: `Penalty ${currentAction === 'deduct' ? 'marked as deducted' : `${currentAction}d`} successfully.`,
      })
    } catch (err) {
      console.error('PENALTY ACTION ERROR:', err)

      Swal.fire({
        icon: 'error',
        title: 'Action Failed',
        text: err.response?.data?.message || 'Unable to process this penalty.',
      })
    } finally {
      setProcessing(false)
    }
  }

  // --------------------------------------------------
  // EXPORT CSV
  // --------------------------------------------------

  const exportCSV = () => {
    if (!filteredPenalties.length) {
      Swal.fire('No Records', 'There are no penalty records to export.', 'info')
      return
    }

    const headers = [
      'Staff ID',
      'Staff Name',
      'Email',
      'Penalty Type',
      'Reason',
      'Penalty Amount',
      'Penalty Date',
      'Deduction Source',
      'Status',
    ]

    const rows = filteredPenalties.map((penalty) => [
      penalty.StaffId || '',
      getStaffName(penalty),
      (penalty.staff?.User || penalty.staff?.user)?.email || '',
      getPenaltyTypeLabel(penalty.penaltyType),
      penalty.reason || '',
      getPenaltyAmount(penalty),
      getDateOnly(getPenaltyDate(penalty)),
      penalty.deductionSource || '',
      penalty.status || '',
    ])

    const escapeCSV = (value) => {
      const text = String(value ?? '')
      return `"${text.replace(/"/g, '""')}"`
    }

    const csv = [
      headers.map(escapeCSV).join(','),
      ...rows.map((row) => row.map(escapeCSV).join(',')),
    ].join('\n')

    const blob = new Blob([`\uFEFF${csv}`], {
      type: 'text/csv;charset=utf-8;',
    })

    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = `staff-penalties-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()

    URL.revokeObjectURL(url)
  }

  // --------------------------------------------------
  // LOADING
  // --------------------------------------------------

  if (loading) {
    return (
      <div className="staff-penalties-luxury d-flex justify-content-center py-5">
        <CSpinner color="primary" />
      </div>
    )
  }

  // --------------------------------------------------
  // MAIN UI
  // --------------------------------------------------

  return (
    <div className="staff-penalties-luxury">
      <CCard className="shadow-sm mb-4">
        <CCardHeader className="d-flex justify-content-between align-items-center flex-wrap gap-3">
          <div>
            <h5 className="mb-1">Staff Penalties Management</h5>
            <small className="text-medium-emphasis">
              Monitor, filter, review and manage attendance-related staff penalties.
            </small>
          </div>

          <div className="d-flex gap-2 flex-wrap">
            <CButton
              color="secondary"
              variant="outline"
              disabled={refreshing}
              onClick={() => getPenalties(false)}
            >
              {refreshing ? <CSpinner size="sm" /> : 'Refresh'}
            </CButton>

            <CButton color="success" variant="outline" onClick={exportCSV}>
              Export CSV
            </CButton>
          </div>
        </CCardHeader>

        <CCardBody>
          {error && (
            <CAlert color="danger" dismissible onClose={() => setError('')}>
              {error}
            </CAlert>
          )}

          {/* ----------------------------------------- */}
          {/* KPI CARDS */}
          {/* ----------------------------------------- */}

          <CRow className="g-3 mb-4">
            <CCol sm={6} xl={3}>
              <CCard className="border-start border-start-4 border-start-primary h-100">
                <CCardBody>
                  <div className="text-medium-emphasis small">Total Penalties</div>
                  <div className="fs-4 fw-semibold">{kpis.totalRecords}</div>
                  <div className="small text-medium-emphasis mt-1">
                    {formatCurrency(kpis.totalAmount)}
                  </div>
                </CCardBody>
              </CCard>
            </CCol>

            <CCol sm={6} xl={3}>
              <CCard className="border-start border-start-4 border-start-warning h-100">
                <CCardBody>
                  <div className="text-medium-emphasis small">Pending Approval</div>
                  <div className="fs-4 fw-semibold">{kpis.pendingCount}</div>
                  <div className="small text-medium-emphasis mt-1">
                    {formatCurrency(kpis.pendingAmount)}
                  </div>
                </CCardBody>
              </CCard>
            </CCol>

            <CCol sm={6} xl={3}>
              <CCard className="border-start border-start-4 border-start-success h-100">
                <CCardBody>
                  <div className="text-medium-emphasis small">Approved / Awaiting Deduction</div>
                  <div className="fs-4 fw-semibold">{kpis.approvedCount}</div>
                  <div className="small text-medium-emphasis mt-1">
                    {formatCurrency(kpis.approvedAmount)}
                  </div>
                </CCardBody>
              </CCard>
            </CCol>

            <CCol sm={6} xl={3}>
              <CCard className="border-start border-start-4 border-start-info h-100">
                <CCardBody>
                  <div className="text-medium-emphasis small">Already Deducted</div>
                  <div className="fs-4 fw-semibold">{kpis.deductedCount}</div>
                  <div className="small text-medium-emphasis mt-1">
                    {formatCurrency(kpis.deductedAmount)}
                  </div>
                </CCardBody>
              </CCard>
            </CCol>
          </CRow>

          {/* ----------------------------------------- */}
          {/* FILTER PANEL */}
          {/* ----------------------------------------- */}

          <CCard className="border mb-4">
            <CCardHeader className="d-flex justify-content-between align-items-center">
              <div>
                <strong>Advanced Filters</strong>
                <div className="small text-medium-emphasis">
                  Filter records by staff, date, status and penalty details.
                </div>
              </div>

              <CBadge color="primary">{filteredPenalties.length} Matching Records</CBadge>
            </CCardHeader>

            <CCardBody>
              <CRow className="g-3">
                <CCol md={6} lg={4}>
                  <CFormInput
                    label="Search"
                    name="search"
                    value={filters.search}
                    onChange={handleFilterChange}
                    placeholder="Staff name, ID, email, phone or reason"
                  />
                </CCol>

                <CCol md={6} lg={4}>
                  <CFormSelect
                    label="Staff Member"
                    name="staffId"
                    value={filters.staffId}
                    onChange={handleFilterChange}
                    options={[
                      { label: 'All Staff', value: '' },
                      ...staffOptions.map((staff) => ({
                        label: staff.name,
                        value: staff.id,
                      })),
                    ]}
                  />
                </CCol>

                <CCol md={6} lg={4}>
                  <CFormSelect
                    label="Penalty Status"
                    name="status"
                    value={filters.status}
                    onChange={handleFilterChange}
                    options={[
                      { label: 'All Statuses', value: '' },
                      { label: 'Pending', value: 'pending' },
                      { label: 'Approved', value: 'approved' },
                      { label: 'Deducted', value: 'deducted' },
                      { label: 'Waived', value: 'waived' },
                    ]}
                  />
                </CCol>

                <CCol md={6} lg={3}>
                  <CFormSelect
                    label="Penalty Type"
                    name="penaltyType"
                    value={filters.penaltyType}
                    onChange={handleFilterChange}
                    options={[
                      { label: 'All Penalty Types', value: '' },
                      { label: 'Late Arrival', value: 'late' },
                      { label: 'Absence', value: 'absent' },
                      { label: 'Overtime', value: 'overtime' },
                      {
                        label: 'Movement Overstay',
                        value: 'movement_overstay',
                      },
                      {
                        label: 'Early Clock-out',
                        value: 'early_clockout',
                      },
                    ]}
                  />
                </CCol>

                <CCol md={6} lg={3}>
                  <CFormSelect
                    label="Deduction Source"
                    name="deductionSource"
                    value={filters.deductionSource}
                    onChange={handleFilterChange}
                    options={[
                      { label: 'All Sources', value: '' },
                      { label: 'Salary', value: 'salary' },
                      { label: 'Commission', value: 'commission' },
                    ]}
                  />
                </CCol>

                <CCol md={6} lg={3}>
                  <CFormInput
                    type="date"
                    label="Start Date"
                    name="startDate"
                    value={filters.startDate}
                    onChange={handleFilterChange}
                  />
                </CCol>

                <CCol md={6} lg={3}>
                  <CFormInput
                    type="date"
                    label="End Date"
                    name="endDate"
                    value={filters.endDate}
                    min={filters.startDate || undefined}
                    onChange={handleFilterChange}
                  />
                </CCol>

                <CCol md={6} lg={4}>
                  <CFormSelect
                    label="Sort By"
                    name="sortBy"
                    value={filters.sortBy}
                    onChange={handleFilterChange}
                    options={[
                      { label: 'Newest First', value: 'newest' },
                      { label: 'Oldest First', value: 'oldest' },
                      { label: 'Highest Amount', value: 'highest' },
                      { label: 'Lowest Amount', value: 'lowest' },
                    ]}
                  />
                </CCol>

                <CCol md={6} lg={4}>
                  <CFormSelect
                    label="Records Per Page"
                    value={itemsPerPage}
                    onChange={(e) => {
                      setItemsPerPage(e.target.value)
                      setCurrentPage(1)
                    }}
                    options={[
                      { label: '10 Records', value: '10' },
                      { label: '20 Records', value: '20' },
                      { label: '50 Records', value: '50' },
                      { label: '100 Records', value: '100' },
                    ]}
                  />
                </CCol>

                <CCol md={12} className="d-flex align-items-end gap-2 flex-wrap">
                  <CButton color="secondary" variant="outline" onClick={clearFilters}>
                    Clear All Filters
                  </CButton>

                  <span className="small text-medium-emphasis">
                    Filters update the results and KPI totals automatically.
                  </span>
                </CCol>
              </CRow>
            </CCardBody>
          </CCard>

          {/* ----------------------------------------- */}
          {/* ADDITIONAL KPI SUMMARY */}
          {/* ----------------------------------------- */}

          <CRow className="g-3 mb-4">
            <CCol md={4}>
              <div className="border rounded p-3 h-100">
                <div className="small text-medium-emphasis">Waived Penalties</div>
                <h5 className="mb-1">{kpis.waivedCount} Records</h5>
                <strong>{formatCurrency(kpis.waivedAmount)}</strong>
              </div>
            </CCol>

            <CCol md={4}>
              <div className="border rounded p-3 h-100">
                <div className="small text-medium-emphasis">Total Approved Amount</div>
                <h5 className="mb-1">{formatCurrency(kpis.approvedAmount)}</h5>
                <span className="small text-medium-emphasis">Awaiting deduction</span>
              </div>
            </CCol>

            <CCol md={4}>
              <div className="border rounded p-3 h-100">
                <div className="small text-medium-emphasis">Total Deducted Amount</div>
                <h5 className="mb-1">{formatCurrency(kpis.deductedAmount)}</h5>
                <span className="small text-medium-emphasis">Completed deductions</span>
              </div>
            </CCol>
          </CRow>

          {/* ----------------------------------------- */}
          {/* PENALTIES TABLE */}
          {/* ----------------------------------------- */}

          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
            <div>
              <h6 className="mb-1">Penalty Records</h6>
              <small className="text-medium-emphasis">
                Showing {firstRecord}–{lastRecord} of {filteredPenalties.length} records
              </small>
            </div>

            <CBadge color="dark">{formatCurrency(kpis.totalAmount)} Total Amount</CBadge>
          </div>

          <CTable responsive hover align="middle" bordered>
            <CTableHead color="light">
              <CTableRow>
                <CTableHeaderCell>#</CTableHeaderCell>
                <CTableHeaderCell>Staff</CTableHeaderCell>
                <CTableHeaderCell>Penalty Type</CTableHeaderCell>
                <CTableHeaderCell>Reason</CTableHeaderCell>
                <CTableHeaderCell>Penalty / Balance</CTableHeaderCell>
                <CTableHeaderCell>Deduction Source</CTableHeaderCell>
                <CTableHeaderCell>Date</CTableHeaderCell>
                <CTableHeaderCell>Status</CTableHeaderCell>
                <CTableHeaderCell>Action</CTableHeaderCell>
              </CTableRow>
            </CTableHead>

            <CTableBody>
              {paginatedPenalties.length === 0 ? (
                <CTableRow>
                  <CTableDataCell colSpan={9} className="text-center py-5">
                    <div className="fw-semibold mb-1">No penalty records found</div>
                    <small className="text-medium-emphasis">
                      Try changing your filters or clearing them.
                    </small>
                  </CTableDataCell>
                </CTableRow>
              ) : (
                paginatedPenalties.map((penalty, index) => (
                  <CTableRow key={penalty.id}>
                    <CTableDataCell>{(safePage - 1) * pageSize + index + 1}</CTableDataCell>

                    <CTableDataCell>
                      <strong>{getStaffName(penalty)}</strong>
                      <div className="small text-medium-emphasis">
                        ID: {penalty.StaffId || penalty.staff?.id || '--'}
                      </div>
                      {getStaffPosition(penalty) && (
                        <div className="small text-medium-emphasis">
                          {getStaffPosition(penalty)}
                        </div>
                      )}
                    </CTableDataCell>

                    <CTableDataCell>{getPenaltyTypeLabel(penalty.penaltyType)}</CTableDataCell>

                    <CTableDataCell>
                      <span title={penalty.reason || ''}>
                        {penalty.reason || 'No reason provided'}
                      </span>
                    </CTableDataCell>

                    <CTableDataCell>
                      <strong>{formatCurrency(getPenaltyAmount(penalty))}</strong>
                      <div className="small text-medium-emphasis">Deducted: {formatCurrency(penalty.deductedAmount || 0)}</div>
                      <div className="small text-medium-emphasis">Balance: {formatCurrency(Math.max(getPenaltyAmount(penalty) - Number(penalty.deductedAmount || 0), 0))}</div>
                    </CTableDataCell>

                    <CTableDataCell>
                      <CBadge color={penalty.deductionSource === 'salary' ? 'primary' : 'info'}>
                        {String(penalty.deductionSource || 'N/A').toUpperCase()}
                      </CBadge>
                    </CTableDataCell>

                    <CTableDataCell>{formatDate(getPenaltyDate(penalty))}</CTableDataCell>

                    <CTableDataCell>{getStatusBadge(penalty.status)}</CTableDataCell>

                    <CTableDataCell>
                      <div className="d-flex gap-1 flex-wrap">
                        <CButton
                          size="sm"
                          color="info"
                          variant="outline"
                          onClick={() => {
                            setSelectedPenalty(penalty)
                            setVisible(true)
                            setCurrentAction('')
                          }}
                        >
                          View
                        </CButton>

                        {penalty.status === 'pending' && (
                          <CButton
                            size="sm"
                            color="success"
                            onClick={() => openActionModal(penalty, 'approve')}
                          >
                            Approve
                          </CButton>
                        )}

                        {penalty.status === 'approved' && (
                          <CButton
                            size="sm"
                            color="primary"
                            onClick={() => openActionModal(penalty, 'deduct')}
                          >
                            Mark Deducted
                          </CButton>
                        )}

                        {penalty.status !== 'deducted' && penalty.status !== 'waived' && (
                          <CButton
                            size="sm"
                            color="secondary"
                            variant="outline"
                            onClick={() => openActionModal(penalty, 'waive')}
                          >
                            Waive
                          </CButton>
                        )}
                      </div>
                    </CTableDataCell>
                  </CTableRow>
                ))
              )}
            </CTableBody>
          </CTable>

          {/* ----------------------------------------- */}
          {/* PAGINATION */}
          {/* ----------------------------------------- */}

          {filteredPenalties.length > 0 && (
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mt-3">
              <small className="text-medium-emphasis">
                Page {safePage} of {totalPages}
              </small>

              <div className="d-flex gap-2">
                <CButton
                  size="sm"
                  color="secondary"
                  variant="outline"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                >
                  Previous
                </CButton>

                <CButton
                  size="sm"
                  color="secondary"
                  variant="outline"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                >
                  Next
                </CButton>
              </div>
            </div>
          )}
        </CCardBody>
      </CCard>

      {/* ------------------------------------------- */}
      {/* REVIEW MODAL */}
      {/* ------------------------------------------- */}

      <CModal
        visible={visible}
        onClose={() => {
          if (!processing) {
            setVisible(false)
            setSelectedPenalty(null)
          }
        }}
        backdrop="static"
      >
        <CModalHeader>
          <CModalTitle>
            {currentAction
              ? `${currentAction.charAt(0).toUpperCase()}${currentAction.slice(1)} Penalty`
              : 'Penalty Details'}
          </CModalTitle>
        </CModalHeader>

        <CModalBody>
          {selectedPenalty && (
            <>
              <div className="border rounded p-3 mb-3">
                <div className="mb-3">
                  <small className="text-medium-emphasis">Staff Member</small>
                  <div className="fw-semibold">{getStaffName(selectedPenalty)}</div>
                </div>

                <CRow className="g-3">
                  <CCol xs={6}>
                    <small className="text-medium-emphasis">Staff ID</small>
                    <div>{selectedPenalty.StaffId || '--'}</div>
                  </CCol>

                  <CCol xs={6}>
                    <small className="text-medium-emphasis">Penalty Type</small>
                    <div>{getPenaltyTypeLabel(selectedPenalty.penaltyType)}</div>
                  </CCol>

                  <CCol xs={6}>
                    <small className="text-medium-emphasis">Penalty Amount</small>
                    <div className="fw-bold">
                      {formatCurrency(getPenaltyAmount(selectedPenalty))}
                    </div>
                  </CCol>

                  <CCol xs={6}>
                    <small className="text-medium-emphasis">Date</small>
                    <div>{formatDate(getPenaltyDate(selectedPenalty))}</div>
                  </CCol>

                  <CCol xs={6}>
                    <small className="text-medium-emphasis">Deduction Source</small>
                    <div>{String(selectedPenalty.deductionSource || 'N/A').toUpperCase()}</div>
                  </CCol>

                  <CCol xs={6}>
                    <small className="text-medium-emphasis">Status</small>
                    <div>{getStatusBadge(selectedPenalty.status)}</div>
                  </CCol>
                </CRow>
              </div>

              <div className="mb-3">
                <strong>Reason</strong>
                <p className="text-medium-emphasis mb-0">
                  {selectedPenalty.reason || 'No reason provided'}
                </p>
              </div>

              {currentAction && (
                <CAlert color="info">
                  You are about to{' '}
                  {currentAction === 'deduct'
                    ? 'mark this penalty as deducted'
                    : `${currentAction} this penalty`}
                  . This action will update the penalty status in your database.
                </CAlert>
              )}

              {currentAction && (
                <CFormTextarea
                  rows={3}
                  label="Internal Note (optional)"
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Enter an internal note for your records..."
                />
              )}
            </>
          )}
        </CModalBody>

        <CModalFooter>
          <CButton
            color="secondary"
            variant="outline"
            disabled={processing}
            onClick={() => {
              setVisible(false)
              setSelectedPenalty(null)
            }}
          >
            Close
          </CButton>

          {currentAction && (
            <CButton
              color={
                currentAction === 'waive'
                  ? 'secondary'
                  : currentAction === 'deduct'
                    ? 'primary'
                    : 'success'
              }
              disabled={processing}
              onClick={performAction}
            >
              {processing ? (
                <>
                  <CSpinner size="sm" className="me-2" />
                  Processing...
                </>
              ) : (
                `Confirm ${currentAction === 'deduct' ? 'Deduction' : currentAction.charAt(0).toUpperCase() + currentAction.slice(1)}`
              )}
            </CButton>
          )}
        </CModalFooter>
      </CModal>
    </div>
  )
}

export default StaffPenalties

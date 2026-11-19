import {
  CCard,
  CCardBody,
  CCardHeader,
  CRow,
  CCol,
  CButton,
  CBadge,
  CTable,
  CTableHead,
  CTableBody,
  CTableRow,
  CTableHeaderCell,
  CTableDataCell,
  CFormInput,
  CFormSelect,
  CSpinner,
  CInputGroup,
  CInputGroupText,
} from '@coreui/react'

import { useState, useEffect, useMemo } from 'react'
import axios from 'axios'
import Swal from 'sweetalert2'
import * as XLSX from 'xlsx'

import CIcon from '@coreui/icons-react'

import {
  cilSearch,
  cilReload,
  cilFilter,
  cilCloudDownload,
  cilCheckCircle,
  cilClock,
  cilMoney,
  cilLoopCircular,
  cilUser,
  cilCalendar,
  cilX,
} from '@coreui/icons'

const Commission = () => {
  const API_URL = import.meta.env.VITE_BACKEND_URL

  const [commissions, setCommissions] = useState([])
  const [loading, setLoading] = useState(false)

  // Bulk payment loading state
  const [bulkPaying, setBulkPaying] = useState(false)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [monthFilter, setMonthFilter] = useState('')
  const [yearFilter, setYearFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [selectedStaff, setSelectedStaff] = useState('')
  const [staffs, setStaffs] = useState([])
  // Approved staff penalties are fetched separately and offset by the backend during payout.
  const [staffPenalties, setStaffPenalties] = useState([])
  const [penaltiesLoading, setPenaltiesLoading] = useState(false)

  // =========================================================
  // FORMAT CURRENCY
  // =========================================================

  const formatCurrency = (amount) => {
    return `₦${Number(amount || 0).toLocaleString('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`
  }

  // =========================================================
  // GET COMMISSIONS
  // =========================================================

  const getCommissions = async () => {
    try {
      setLoading(true)

      const token = localStorage.getItem('token')

      const response = await axios.get(`${API_URL}api/v1/commissions`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      setCommissions(response.data.commissions || [])
    } catch (error) {
      console.error('Commission Error:', error)

      Swal.fire({
        icon: 'error',
        title: 'Unable to Load Commissions',
        text: error?.response?.data?.message || 'There was a problem loading commission records.',
      })
    } finally {
      setLoading(false)
    }
  }

  // =========================================================
  // GET STAFF
  // =========================================================

  const getStaffs = async () => {
    try {
      const token = localStorage.getItem('token')

      const response = await axios.get(`${API_URL}api/v1/staffs`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      setStaffs(response.data.staffs || [])
    } catch (error) {
      console.error('Staff Error:', error)
    }
  }

  // =========================================================
  // GET STAFF PENALTIES
  // =========================================================
  // Expected route: GET /api/v1/staff-penalties
  // It should return { penalties: [...] } or { staffPenalties: [...] }.
  // Only approved, not-yet-fully-deducted penalties are included in the
  // payable deduction preview. The commission controller remains responsible
  // for applying the actual deduction when a payout is recorded.

  const getStaffPenalties = async () => {
    try {
      setPenaltiesLoading(true)
      const token = localStorage.getItem('token')
      const response = await axios.get(`${API_URL}api/v1/staff-penalties`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      setStaffPenalties(
        response.data.penalties ||
        response.data.staffPenalties ||
        response.data.data ||
        [],
      )
    } catch (error) {
      console.error('Staff Penalty Error:', error)
      // Keep commission loading independent if the penalties route is not
      // mounted yet. The payout controller still performs its own deduction.
      setStaffPenalties([])
    } finally {
      setPenaltiesLoading(false)
    }
  }

  // =========================================================
  // INITIAL LOAD
  // =========================================================

  useEffect(() => {
    const fetchData = async () => {
      await Promise.all([getCommissions(), getStaffs(), getStaffPenalties()])
    }

    fetchData()
  }, [])

  // =========================================================
  // COMMISSION HELPERS
  // =========================================================

  const getOriginalCommission = (item) => {
    if (item.originalCommissionAmount !== undefined && item.originalCommissionAmount !== null) {
      return Number(item.originalCommissionAmount)
    }

    return Number(item.commissionAmount || 0)
  }

  const getCurrentCommission = (item) => {
    return Number(item.commissionAmount || 0)
  }

  const getReturnedCommission = (item) => {
    if (item.returnedCommissionAmount !== undefined && item.returnedCommissionAmount !== null) {
      return Number(item.returnedCommissionAmount)
    }

    const original = getOriginalCommission(item)

    const current = getCurrentCommission(item)

    return Math.max(original - current, 0)
  }

  const isReturned = (item) => {
    if (item.returned === true) return true

    if (item.isReturned === true) return true

    if (Number(item.returnedServiceTotal || 0) > 0) {
      return true
    }

    if (item.Sale?.status === 'refunded' || item.Sale?.status === 'voided') {
      return true
    }

    return false
  }

  // =========================================================
  // PENALTY HELPERS AND FILTERED PENALTIES
  // =========================================================

  const getPenaltyBalance = (penalty) => {
    const total = Number(penalty.penaltyAmount || 0)
    const deducted = Number(penalty.deductedAmount || 0)
    return Math.max(total - deducted, 0)
  }

  const filteredPenalties = useMemo(() => {
    return staffPenalties.filter((penalty) => {
      const penaltyStaffId = penalty.StaffId ?? penalty.staffId ?? penalty.Staff?.id
      const staffMatch =
        selectedStaff === '' || String(penaltyStaffId) === String(selectedStaff)

      const penaltyStatus = String(penalty.status || '').toLowerCase()
      const statusMatch =
        statusFilter === '' ||
        (statusFilter === 'pending' && ['pending', 'approved'].includes(penaltyStatus)) ||
        (statusFilter === 'paid' && penaltyStatus === 'deducted')

      const penaltyDate = penalty.penaltyDate ? new Date(penalty.penaltyDate) : null
      const monthMatch =
        monthFilter === '' ||
        (penaltyDate && penaltyDate.getMonth() + 1 === Number(monthFilter))
      const yearMatch =
        yearFilter === '' ||
        (penaltyDate && penaltyDate.getFullYear() === Number(yearFilter))

      let fromMatch = true
      let toMatch = true
      if (dateFrom) fromMatch = penaltyDate && penaltyDate >= new Date(`${dateFrom}T00:00:00`)
      if (dateTo) toMatch = penaltyDate && penaltyDate <= new Date(`${dateTo}T23:59:59.999`)

      const staffName =
        penalty.Staff?.User?.fullname ||
        penalty.Staff?.User?.name ||
        penalty.Staff?.name ||
        ''
      const searchMatch =
        `${staffName} ${penalty.reason || ''} ${penalty.penaltyType || ''}`
          .toLowerCase()
          .includes(search.toLowerCase())

      return staffMatch && statusMatch && monthMatch && yearMatch &&
        fromMatch && toMatch && searchMatch
    })
  }, [staffPenalties, selectedStaff, statusFilter, monthFilter, yearFilter, dateFrom, dateTo, search])

  const approvedPenaltyBalance = useMemo(() => {
    return filteredPenalties.reduce((sum, penalty) => {
      if (String(penalty.status || '').toLowerCase() !== 'approved') return sum
      return sum + getPenaltyBalance(penalty)
    }, 0)
  }, [filteredPenalties])

  const pendingPenaltyAmount = useMemo(() => {
    return filteredPenalties.reduce((sum, penalty) => {
      if (!['pending', 'approved'].includes(String(penalty.status || '').toLowerCase())) return sum
      return sum + getPenaltyBalance(penalty)
    }, 0)
  }, [filteredPenalties])

  // =========================================================
  // FILTERED COMMISSIONS
  // =========================================================

  const filteredCommissions = useMemo(() => {
    return commissions.filter((commission) => {
      const staffName =
        commission.Staff?.User?.fullname ||
        commission.Staff?.User?.name ||
        commission.Staff?.name ||
        ''

      const receiptNumber = commission.Sale?.receiptNumber || commission.Sale?.ReceiptNumber || ''

      const searchText = `${staffName} ${receiptNumber}`.toLowerCase()

      const searchMatch = searchText.includes(search.toLowerCase())

      const staffMatch =
        selectedStaff === '' || String(commission.StaffId) === String(selectedStaff)

      const statusMatch = statusFilter === '' || commission.status === statusFilter

      const date = commission.commissionDate ? new Date(commission.commissionDate) : null

      const monthMatch = monthFilter === '' || (date && date.getMonth() + 1 === Number(monthFilter))

      const yearMatch = yearFilter === '' || (date && date.getFullYear() === Number(yearFilter))

      let dateFromMatch = true
      let dateToMatch = true

      if (dateFrom) {
        const fromDate = new Date(`${dateFrom}T00:00:00`)

        dateFromMatch = date && date >= fromDate
      }

      if (dateTo) {
        const toDate = new Date(`${dateTo}T23:59:59.999`)

        dateToMatch = date && date <= toDate
      }

      return (
        searchMatch &&
        staffMatch &&
        statusMatch &&
        monthMatch &&
        yearMatch &&
        dateFromMatch &&
        dateToMatch
      )
    })
  }, [commissions, search, selectedStaff, statusFilter, monthFilter, yearFilter, dateFrom, dateTo])

  // =========================================================
  // PENDING COMMISSIONS FOR BULK PAYMENT
  // =========================================================
  //
  // IMPORTANT:
  // This is based on the currently filtered records.
  //
  // Therefore:
  //
  // Staff = John
  // Status = Pending
  // Month = September
  //
  // Pay All Pending will ONLY pay John's pending
  // September commissions.
  //
  // =========================================================

  const pendingFilteredCommissions = useMemo(() => {
    return filteredCommissions.filter(
      (item) => item.status === 'pending' && getCurrentCommission(item) > 0,
    )
  }, [filteredCommissions])

  // =========================================================
  // BULK PENDING TOTAL
  // =========================================================

  const bulkPendingTotal = useMemo(() => {
    return pendingFilteredCommissions.reduce((sum, item) => sum + getCurrentCommission(item), 0)
  }, [pendingFilteredCommissions])

  // Gross pending commission less the approved penalty balance is the
  // estimated cash payout. The backend applies the exact deduction at payment.
  const estimatedPenaltyDeduction = Math.min(approvedPenaltyBalance, bulkPendingTotal)
  const estimatedNetPayout = Math.max(bulkPendingTotal - estimatedPenaltyDeduction, 0)

  // =========================================================
  // SELECTED STAFF NAME
  // =========================================================

  const selectedStaffName = useMemo(() => {
    if (!selectedStaff) {
      return 'All Staff'
    }

    const staff = staffs.find((item) => String(item.id) === String(selectedStaff))

    if (!staff) {
      return 'Selected Staff'
    }

    return staff.User?.fullname || staff.User?.name || staff.name || `Staff #${staff.id}`
  }, [selectedStaff, staffs])

  // =========================================================
  // COMMISSION KPIs
  // =========================================================

  const totalCommission = filteredCommissions.reduce((sum, item) => {
    return sum + Number(item.currentCommissionAmount ?? item.commissionAmount ?? 0)
  }, 0)

  const pendingCommission = filteredCommissions.reduce((sum, item) => {
    if (item.status !== 'pending') {
      return sum
    }

    return sum + Number(item.currentCommissionAmount ?? item.commissionAmount ?? 0)
  }, 0)

  const paidCommission = filteredCommissions.reduce((sum, item) => {
    if (item.status !== 'paid') {
      return sum
    }

    return sum + Number(item.currentCommissionAmount ?? item.commissionAmount ?? 0)
  }, 0)

  const returnedCommission = filteredCommissions.reduce((sum, item) => {
    return sum + Number(item.returnedCommissionAmount || 0)
  }, 0)

  // Penalty KPIs are scoped by the same staff/date/status filters.
  const netPendingCommission = Math.max(pendingCommission - approvedPenaltyBalance, 0)

  // =========================================================
  // RESET FILTERS
  // =========================================================

  const resetFilters = () => {
    setSearch('')
    setStatusFilter('')
    setMonthFilter('')
    setYearFilter('')
    setSelectedStaff('')
    setDateFrom('')
    setDateTo('')
  }

  const hasFilters =
    search || statusFilter || monthFilter || yearFilter || selectedStaff || dateFrom || dateTo

  // =========================================================
  // MARK SINGLE COMMISSION AS PAID
  // =========================================================

  const markPaid = async (id, amount) => {
    if (Number(amount || 0) <= 0) {
      Swal.fire({
        icon: 'warning',
        title: 'No Commission Due',
        text: 'This commission has no outstanding amount to pay.',
      })

      return
    }

    const result = await Swal.fire({
      title: 'Mark Commission as Paid?',
      text: `You are about to mark ${formatCurrency(amount)} as paid.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Yes, Mark as Paid',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#198754',
    })

    if (!result.isConfirmed) return

    try {
      const token = localStorage.getItem('token')

      await axios.put(
        `${API_URL}api/v1/commissions/${id}/pay`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      )

      await Swal.fire({
        icon: 'success',
        title: 'Payment Recorded',
        text: 'Commission has been marked as paid.',
        timer: 1800,
        showConfirmButton: false,
      })

      await getCommissions()
    } catch (error) {
      console.error(error)

      Swal.fire({
        icon: 'error',
        title: 'Payment Failed',
        text: error?.response?.data?.message || 'Unable to mark commission as paid.',
      })
    }
  }

  // =========================================================
  // PAY ALL FILTERED PENDING COMMISSIONS
  // =========================================================

  const payAllPending = async () => {
    if (pendingFilteredCommissions.length === 0) {
      Swal.fire({
        icon: 'info',
        title: 'Nothing to Pay',
        text: 'There are no pending commissions matching the current filters.',
      })

      return
    }

    // -------------------------------------------------------
    // Build IDs
    // -------------------------------------------------------

    const commissionIds = pendingFilteredCommissions.map((item) => item.id)

    // -------------------------------------------------------
    // Confirmation
    // -------------------------------------------------------

    const result = await Swal.fire({
      title: 'Pay All Pending Commissions?',
      html: `
          <div style="text-align:left">
            <div style="margin-bottom:10px">
              <strong>Staff:</strong>
              ${selectedStaffName}
            </div>

            <div style="margin-bottom:10px">
              <strong>Pending Records:</strong>
              ${pendingFilteredCommissions.length}
            </div>

            <div style="
              padding:14px;
              border-radius:8px;
              background:#f8f9fa;
              margin-top:12px;
            ">
              <div style="
                font-size:12px;
                color:#6c757d;
                margin-bottom:4px;
              ">
                TOTAL PAYMENT
              </div>

              <div style="
                font-size:24px;
                font-weight:700;
                color:#198754;
              ">
                ${formatCurrency(bulkPendingTotal)}
              </div>
            </div>

            <div style="
              margin-top:15px;
              font-size:13px;
              color:#6c757d;
            ">
              All matching pending commission
              records will be marked as paid.
            </div>
          </div>
        `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Yes, Pay All',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#198754',
      reverseButtons: true,
    })

    if (!result.isConfirmed) {
      return
    }

    try {
      setBulkPaying(true)

      const token = localStorage.getItem('token')

      // -----------------------------------------------------
      // IMPORTANT
      //
      // Backend endpoint:
      //
      // PUT /api/v1/commissions/pay-bulk
      //
      // Body:
      //
      // {
      //   commissionIds: [...]
      // }
      // -----------------------------------------------------

      const response = await axios.put(
        `${API_URL}api/v1/commissions/pay-bulk`,
        {
          commissionIds,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        },
      )

      const paidCount = response.data?.paidCount ?? commissionIds.length

      const paidAmount = response.data?.paidAmount ?? bulkPendingTotal

      await getCommissions()

      await Swal.fire({
        icon: 'success',
        title: 'Payment Completed',
        html: `
          <div>
            <p class="mb-2">
              <strong>${paidCount}</strong>
              commission record${paidCount !== 1 ? 's' : ''} marked as paid.
            </p>

            <div style="
              font-size:24px;
              font-weight:700;
              color:#198754;
              margin-top:10px;
            ">
              ${formatCurrency(paidAmount)}
            </div>
          </div>
        `,
        confirmButtonColor: '#198754',
      })
    } catch (error) {
      console.error('Bulk Commission Payment Error:', error)

      Swal.fire({
        icon: 'error',
        title: 'Bulk Payment Failed',
        text: error?.response?.data?.message || 'Unable to process the bulk commission payment.',
      })
    } finally {
      setBulkPaying(false)
    }
  }

  // =========================================================
  // EXPORT EXCEL
  // =========================================================

  const exportExcel = () => {
    if (!filteredCommissions.length) {
      Swal.fire({
        icon: 'info',
        title: 'Nothing to Export',
        text: 'There are no commission records matching your filters.',
      })

      return
    }

    const worksheetData = filteredCommissions.map((item) => ({
      Staff: item.Staff?.User?.fullname || item.Staff?.name || 'Unknown',

      Receipt: item.Sale?.receiptNumber || item.Sale?.ReceiptNumber || '-',

      OriginalCommission: getOriginalCommission(item),

      ReturnedCommission: getReturnedCommission(item),

      CurrentCommission: getCurrentCommission(item),

      Rate: `${Number(item.commissionRate || 0)}%`,

      Date: item.commissionDate,

      Status: item.status?.toUpperCase() || '',

      Returned: isReturned(item) ? 'YES' : 'NO',
    }))

    const worksheet = XLSX.utils.json_to_sheet(worksheetData)

    const workbook = XLSX.utils.book_new()

    XLSX.utils.book_append_sheet(workbook, worksheet, 'Commissions')

    const penaltyWorksheet = XLSX.utils.json_to_sheet(
      filteredPenalties.map((penalty) => ({
        Staff: penalty.Staff?.User?.fullname || penalty.Staff?.User?.name || penalty.Staff?.name || `Staff #${penalty.StaffId || penalty.staffId || '-'}`,
        Type: penalty.penaltyType,
        Reason: penalty.reason || '',
        PenaltyAmount: Number(penalty.penaltyAmount || 0),
        DeductedAmount: Number(penalty.deductedAmount || 0),
        OutstandingBalance: getPenaltyBalance(penalty),
        Date: penalty.penaltyDate,
        Status: penalty.status,
      })),
    )
    XLSX.utils.book_append_sheet(workbook, penaltyWorksheet, 'Staff Penalties')

    XLSX.writeFile(workbook, 'CommissionReport.xlsx')
  }

  // =========================================================
  // STATUS BADGE
  // =========================================================

  const renderStatus = (status) => {
    if (status === 'paid') {
      return (
        <CBadge color="success" className="px-3 py-2">
          <CIcon icon={cilCheckCircle} size="sm" className="me-1" />
          PAID
        </CBadge>
      )
    }

    return (
      <CBadge color="warning" className="px-3 py-2">
        <CIcon icon={cilClock} size="sm" className="me-1" />
        PENDING
      </CBadge>
    )
  }

  // =========================================================
  // RENDER
  // =========================================================

  return (
    <div className="commission-page">
      {/* =====================================================
          PAGE HEADER
      ====================================================== */}

      <CCard className="border-0 shadow-sm mb-4">
        <CCardBody className="p-4">
          <CRow className="align-items-center">
            <CCol md={7}>
              <div className="d-flex align-items-center">
                <div
                  className="rounded-circle bg-primary bg-opacity-10 d-flex align-items-center justify-content-center me-3"
                  style={{
                    width: '52px',
                    height: '52px',
                  }}
                >
                  <CIcon icon={cilMoney} size="xl" className="text-primary" />
                </div>

                <div>
                  <h3 className="fw-bold mb-1">Staff Commission</h3>

                  <div className="text-body-secondary">
                    Track staff earnings, payments, adjustments and returned services.
                  </div>
                </div>
              </div>
            </CCol>

            <CCol md={5} className="text-md-end mt-3 mt-md-0">
              <CButton
                color="light"
                className="me-2 border"
                onClick={() => Promise.all([getCommissions(), getStaffPenalties()])}
                disabled={loading || bulkPaying}
              >
                <CIcon icon={cilReload} className="me-2" />
                Refresh
              </CButton>

              <CButton
                color="primary"
                onClick={exportExcel}
                disabled={!filteredCommissions.length || bulkPaying}
              >
                <CIcon icon={cilCloudDownload} className="me-2" />
                Export Excel
              </CButton>
            </CCol>
          </CRow>
        </CCardBody>
      </CCard>

      {/* =====================================================
          KPI CARDS
      ====================================================== */}

      <CRow className="mb-4">
        {/* TOTAL */}

        <CCol sm={6} xl={3} className="mb-3 mb-xl-0">
          <CCard className="border-0 shadow-sm h-100">
            <CCardBody>
              <div className="d-flex justify-content-between">
                <div>
                  <div className="text-body-secondary small fw-semibold mb-2">
                    CURRENT COMMISSION
                  </div>

                  <h4 className="fw-bold mb-1">{formatCurrency(totalCommission)}</h4>

                  <small className="text-body-secondary">
                    {filteredCommissions.length} record
                    {filteredCommissions.length !== 1 ? 's' : ''}
                  </small>
                </div>

                <div
                  className="rounded-circle bg-primary bg-opacity-10 d-flex align-items-center justify-content-center"
                  style={{
                    width: 45,
                    height: 45,
                  }}
                >
                  <CIcon icon={cilMoney} className="text-primary" />
                </div>
              </div>
            </CCardBody>
          </CCard>
        </CCol>

        {/* PENDING */}

        <CCol sm={6} xl={3} className="mb-3 mb-xl-0">
          <CCard className="border-0 shadow-sm h-100">
            <CCardBody>
              <div className="d-flex justify-content-between">
                <div>
                  <div className="text-body-secondary small fw-semibold mb-2">PENDING</div>

                  <h4 className="fw-bold mb-1 text-warning">{formatCurrency(pendingCommission)}</h4>

                  <small className="text-body-secondary">Awaiting payment</small>
                </div>

                <div
                  className="rounded-circle bg-warning bg-opacity-10 d-flex align-items-center justify-content-center"
                  style={{
                    width: 45,
                    height: 45,
                  }}
                >
                  <CIcon icon={cilClock} className="text-warning" />
                </div>
              </div>
            </CCardBody>
          </CCard>
        </CCol>

        {/* PAID */}

        <CCol sm={6} xl={3} className="mb-3 mb-xl-0">
          <CCard className="border-0 shadow-sm h-100">
            <CCardBody>
              <div className="d-flex justify-content-between">
                <div>
                  <div className="text-body-secondary small fw-semibold mb-2">PAID</div>

                  <h4 className="fw-bold mb-1 text-success">{formatCurrency(paidCommission)}</h4>

                  <small className="text-body-secondary">Completed payments</small>
                </div>

                <div
                  className="rounded-circle bg-success bg-opacity-10 d-flex align-items-center justify-content-center"
                  style={{
                    width: 45,
                    height: 45,
                  }}
                >
                  <CIcon icon={cilCheckCircle} className="text-success" />
                </div>
              </div>
            </CCardBody>
          </CCard>
        </CCol>

        {/* RETURNED */}

        <CCol sm={6} xl={3}>
          <CCard className="border-0 shadow-sm h-100">
            <CCardBody>
              <div className="d-flex justify-content-between">
                <div>
                  <div className="text-body-secondary small fw-semibold mb-2">
                    RETURN ADJUSTMENTS
                  </div>

                  <h4 className="fw-bold mb-1 text-danger">{formatCurrency(returnedCommission)}</h4>

                  <small className="text-body-secondary">Commission removed</small>
                </div>

                <div
                  className="rounded-circle bg-danger bg-opacity-10 d-flex align-items-center justify-content-center"
                  style={{
                    width: 45,
                    height: 45,
                  }}
                >
                  <CIcon icon={cilLoopCircular} className="text-danger" />
                </div>
              </div>
            </CCardBody>
          </CCard>
        </CCol>

        {/* APPROVED PENALTY DEDUCTIONS */}
        <CCol sm={6} xl={3} className="mb-3 mb-xl-0">
          <CCard className="border-0 shadow-sm h-100">
            <CCardBody>
              <div className="text-body-secondary small fw-semibold mb-2">
                APPROVED PENALTIES
              </div>
              <h4 className="fw-bold mb-1 text-danger">
                {formatCurrency(approvedPenaltyBalance)}
              </h4>
              <small className="text-body-secondary">
                {filteredPenalties.filter((p) => p.status === 'approved' && getPenaltyBalance(p) > 0).length} approved outstanding penalty record(s)
              </small>
            </CCardBody>
          </CCard>
        </CCol>

        {/* ESTIMATED NET PENDING */}
        <CCol sm={6} xl={3} className="mb-3 mb-xl-0">
          <CCard className="border-0 shadow-sm h-100">
            <CCardBody>
              <div className="text-body-secondary small fw-semibold mb-2">
                NET PENDING PAYOUT
              </div>
              <h4 className="fw-bold mb-1 text-success">
                {formatCurrency(netPendingCommission)}
              </h4>
              <small className="text-body-secondary">
                Pending commission less approved penalties
              </small>
            </CCardBody>
          </CCard>
        </CCol>
      </CRow>

      {/* =====================================================
          FILTERS
      ====================================================== */}

      <CCard className="border-0 shadow-sm mb-4">
        <CCardHeader className="bg-white border-0 pt-4 px-4">
          <div className="d-flex justify-content-between align-items-center">
            <div className="d-flex align-items-center">
              <CIcon icon={cilFilter} className="me-2 text-primary" />

              <strong>Commission Filters</strong>
            </div>

            {hasFilters && (
              <CButton color="light" size="sm" className="border" onClick={resetFilters}>
                <CIcon icon={cilX} className="me-1" />
                Clear Filters
              </CButton>
            )}
          </div>
        </CCardHeader>

        <CCardBody className="px-4 pb-4">
          <CRow className="g-3">
            {/* SEARCH */}

            <CCol xs={12} lg={4}>
              <label className="form-label small fw-semibold">Search</label>

              <CInputGroup>
                <CInputGroupText>
                  <CIcon icon={cilSearch} />
                </CInputGroupText>

                <CFormInput
                  placeholder="Staff name or receipt number..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </CInputGroup>
            </CCol>

            {/* STAFF */}

            <CCol xs={12} sm={6} lg={2}>
              <label className="form-label small fw-semibold">Staff</label>

              <CFormSelect value={selectedStaff} onChange={(e) => setSelectedStaff(e.target.value)}>
                <option value="">All Staff</option>

                {staffs.map((staff) => (
                  <option key={staff.id} value={staff.id}>
                    {staff.User?.fullname || staff.User?.name || staff.name || `Staff #${staff.id}`}
                  </option>
                ))}
              </CFormSelect>
            </CCol>

            {/* STATUS */}

            <CCol xs={12} sm={6} lg={2}>
              <label className="form-label small fw-semibold">Status</label>

              <CFormSelect value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All Status</option>

                <option value="pending">Pending</option>

                <option value="paid">Paid</option>
              </CFormSelect>
            </CCol>

            {/* FROM DATE */}

            <CCol xs={12} sm={6} lg={2}>
              <label className="form-label small fw-semibold">From Date</label>

              <CFormInput
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </CCol>

            {/* TO DATE */}

            <CCol xs={12} sm={6} lg={2}>
              <label className="form-label small fw-semibold">To Date</label>

              <CFormInput
                type="date"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </CCol>

            {/* MONTH */}

            <CCol xs={12} sm={6} lg={2}>
              <label className="form-label small fw-semibold">Month</label>

              <CFormSelect value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)}>
                <option value="">All Months</option>

                {[
                  'January',
                  'February',
                  'March',
                  'April',
                  'May',
                  'June',
                  'July',
                  'August',
                  'September',
                  'October',
                  'November',
                  'December',
                ].map((month, index) => (
                  <option key={month} value={index + 1}>
                    {month}
                  </option>
                ))}
              </CFormSelect>
            </CCol>

            {/* YEAR */}

            <CCol xs={12} sm={6} lg={2}>
              <label className="form-label small fw-semibold">Year</label>

              <CFormSelect value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
                <option value="">All Years</option>

                {Array.from(
                  {
                    length: 7,
                  },
                  (_, index) => new Date().getFullYear() - index,
                ).map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </CFormSelect>
            </CCol>
          </CRow>
        </CCardBody>
      </CCard>

      {/* =====================================================
          BULK PAYMENT PANEL
      ====================================================== */}

      {statusFilter === 'pending' && pendingFilteredCommissions.length > 0 && (
        <CCard
          className="border-0 shadow-sm mb-4"
          style={{
            borderLeft: '4px solid #198754',
          }}
        >
          <CCardBody className="p-4">
            <CRow className="align-items-center">
              <CCol md={7}>
                <div className="d-flex align-items-center">
                  <div
                    className="rounded-circle bg-success bg-opacity-10 d-flex align-items-center justify-content-center me-3"
                    style={{
                      width: 52,
                      height: 52,
                    }}
                  >
                    <CIcon icon={cilCheckCircle} size="xl" className="text-success" />
                  </div>

                  <div>
                    <h5 className="fw-bold mb-1">Pending Commission Payments</h5>

                    <div className="text-body-secondary">
                      <strong>{pendingFilteredCommissions.length}</strong> pending record
                      {pendingFilteredCommissions.length !== 1 ? 's' : ''} for{' '}
                      <strong>{selectedStaffName}</strong>
                    </div>
                  </div>
                </div>
              </CCol>

              <CCol md={5} className="text-md-end mt-3 mt-md-0">
                <div className="mb-2">
                  <small className="text-body-secondary d-block">GROSS COMMISSION</small>

                  <span
                    className="fw-bold text-success"
                    style={{
                      fontSize: '24px',
                    }}
                  >
                    {formatCurrency(bulkPendingTotal)}
                  </span>
                </div>

                <div className="mb-2">
                  <small className="text-body-secondary d-block">
                    APPROVED PENALTY DEDUCTION
                  </small>
                  <span className="fw-semibold text-danger">
                    - {formatCurrency(estimatedPenaltyDeduction)}
                  </span>
                </div>

                <div className="mb-3">
                  <small className="text-body-secondary d-block">ESTIMATED CASH PAYOUT</small>
                  <span className="fw-bold text-success" style={{ fontSize: '24px' }}>
                    {formatCurrency(estimatedNetPayout)}
                  </span>
                </div>

                <CButton
                  color="success"
                  size="lg"
                  disabled={bulkPaying || pendingFilteredCommissions.length === 0}
                  onClick={payAllPending}
                >
                  {bulkPaying ? (
                    <>
                      <CSpinner size="sm" className="me-2" />
                      Processing Payment...
                    </>
                  ) : (
                    <>
                      <CIcon icon={cilCheckCircle} className="me-2" />
                      Pay All Pending
                    </>
                  )}
                </CButton>
              </CCol>
            </CRow>

            {/* FILTER SUMMARY */}

            <div className="mt-3 pt-3 border-top">
              <small className="text-body-secondary">
                Payment includes all pending commission records currently matching your filters.
                {selectedStaff && (
                  <>
                    {' '}
                    Staff: <strong>{selectedStaffName}</strong>.
                  </>
                )}
                {dateFrom && (
                  <>
                    {' '}
                    From: <strong>{dateFrom}</strong>.
                  </>
                )}
                {dateTo && (
                  <>
                    {' '}
                    To: <strong>{dateTo}</strong>.
                  </>
                )}
              </small>
            </div>
          </CCardBody>
        </CCard>
      )}

      {/* =====================================================
          TABLE
      ====================================================== */}

      <CCard className="border-0 shadow-sm">
        <CCardHeader className="bg-white border-0 p-4">
          <CRow className="align-items-center">
            <CCol md={6}>
              <h5 className="fw-bold mb-1">Commission Records</h5>

              <div className="text-body-secondary small">
                Showing <strong>{filteredCommissions.length}</strong> of{' '}
                <strong>{commissions.length}</strong> commission records
              </div>
            </CCol>

            <CCol md={6} className="text-md-end mt-3 mt-md-0">
              {selectedStaff && (
                <CBadge color="primary" className="px-3 py-2">
                  <CIcon icon={cilUser} className="me-1" />
                  Staff Filter Applied
                </CBadge>
              )}
            </CCol>
          </CRow>
        </CCardHeader>

        <CCardBody className="p-0">
          {loading ? (
            <div className="text-center py-5">
              <CSpinner color="primary" />

              <div className="text-body-secondary mt-3">Loading commission records...</div>
            </div>
          ) : filteredCommissions.length === 0 ? (
            <div className="text-center py-5 px-3">
              <div
                className="rounded-circle bg-light d-flex align-items-center justify-content-center mx-auto mb-3"
                style={{
                  width: 70,
                  height: 70,
                }}
              >
                <CIcon icon={cilMoney} size="xl" className="text-body-secondary" />
              </div>

              <h5 className="fw-bold">No Commission Records</h5>

              <p className="text-body-secondary mb-3">
                No commission records match the selected filters.
              </p>

              {hasFilters && (
                <CButton color="primary" variant="outline" onClick={resetFilters}>
                  Clear Filters
                </CButton>
              )}
            </div>
          ) : (
            <div className="table-responsive">
              <CTable hover align="middle" className="mb-0">
                <CTableHead>
                  <CTableRow>
                    <CTableHeaderCell className="px-4">#</CTableHeaderCell>

                    <CTableHeaderCell>Staff</CTableHeaderCell>

                    <CTableHeaderCell>Receipt</CTableHeaderCell>

                    <CTableHeaderCell>Rate</CTableHeaderCell>

                    <CTableHeaderCell className="text-end">Original</CTableHeaderCell>

                    <CTableHeaderCell className="text-end">Returned</CTableHeaderCell>

                    <CTableHeaderCell className="text-end">Current</CTableHeaderCell>

                    <CTableHeaderCell>Date</CTableHeaderCell>

                    <CTableHeaderCell>Status</CTableHeaderCell>

                    <CTableHeaderCell className="text-end px-4">Action</CTableHeaderCell>
                  </CTableRow>
                </CTableHead>

                <CTableBody>
                  {filteredCommissions.map((item, index) => {
                    const original = getOriginalCommission(item)

                    const returned = getReturnedCommission(item)

                    const current = getCurrentCommission(item)

                    const returnedRecord = isReturned(item)

                    return (
                      <CTableRow key={item.id}>
                        <CTableDataCell className="px-4 text-body-secondary">
                          {index + 1}
                        </CTableDataCell>

                        {/* STAFF */}

                        <CTableDataCell>
                          <div className="d-flex align-items-center">
                            <div
                              className="rounded-circle bg-primary bg-opacity-10 text-primary d-flex align-items-center justify-content-center me-2 fw-bold"
                              style={{
                                width: 38,
                                height: 38,
                              }}
                            >
                              {(item.Staff?.User?.fullname || item.Staff?.name || 'S')
                                .charAt(0)
                                .toUpperCase()}
                            </div>

                            <div>
                              <div className="fw-semibold">
                                {item.Staff?.User?.fullname ||
                                  item.Staff?.User?.name ||
                                  item.Staff?.name ||
                                  'Unknown Staff'}
                              </div>

                              {returnedRecord && (
                                <small className="text-danger">
                                  <CIcon icon={cilLoopCircular} size="sm" className="me-1" />
                                  Return adjustment
                                </small>
                              )}
                            </div>
                          </div>
                        </CTableDataCell>

                        {/* RECEIPT */}

                        <CTableDataCell>
                          <span className="fw-semibold">
                            {item.Sale?.receiptNumber || item.Sale?.ReceiptNumber || '-'}
                          </span>
                        </CTableDataCell>

                        {/* RATE */}

                        <CTableDataCell>
                          <CBadge color="secondary" className="px-2 py-1">
                            {Number(item.commissionRate || 0)}%
                          </CBadge>
                        </CTableDataCell>

                        {/* ORIGINAL */}

                        <CTableDataCell className="text-end">
                          <span className="text-body-secondary">{formatCurrency(original)}</span>
                        </CTableDataCell>

                        {/* RETURNED */}

                        <CTableDataCell className="text-end">
                          {returned > 0 ? (
                            <span className="text-danger fw-semibold">
                              - {formatCurrency(returned)}
                            </span>
                          ) : (
                            <span className="text-body-secondary">—</span>
                          )}
                        </CTableDataCell>

                        {/* CURRENT */}

                        <CTableDataCell className="text-end">
                          <span
                            className={`fw-bold ${
                              current > 0 ? 'text-success' : 'text-body-secondary'
                            }`}
                          >
                            {formatCurrency(current)}
                          </span>
                        </CTableDataCell>

                        {/* DATE */}

                        <CTableDataCell>
                          <div className="d-flex align-items-center">
                            <CIcon
                              icon={cilCalendar}
                              size="sm"
                              className="me-2 text-body-secondary"
                            />

                            {item.commissionDate
                              ? new Date(item.commissionDate).toLocaleDateString('en-NG', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                })
                              : '-'}
                          </div>
                        </CTableDataCell>

                        {/* STATUS */}

                        <CTableDataCell>{renderStatus(item.status)}</CTableDataCell>

                        {/* ACTION */}

                        <CTableDataCell className="text-end px-4">
                          {item.status === 'pending' ? (
                            <CButton
                              size="sm"
                              color="success"
                              variant="outline"
                              disabled={current <= 0 || bulkPaying}
                              onClick={() => markPaid(item.id, current)}
                            >
                              <CIcon icon={cilCheckCircle} className="me-1" />
                              Pay
                            </CButton>
                          ) : (
                            <span className="text-success small fw-semibold">
                              <CIcon icon={cilCheckCircle} size="sm" className="me-1" />
                              Paid
                            </span>
                          )}
                        </CTableDataCell>
                      </CTableRow>
                    )
                  })}
                </CTableBody>
              </CTable>
            </div>
          )}
        </CCardBody>
      </CCard>

      {/* =====================================================
          STAFF PENALTY DEDUCTIONS
      ====================================================== */}
      <CCard className="border-0 shadow-sm mt-4">
        <CCardHeader className="bg-white border-0 p-4">
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
            <div>
              <h5 className="fw-bold mb-1">Staff Penalty Deductions</h5>
              <div className="text-body-secondary small">
                Approved penalties are automatically offset against the selected staff member's commission when payment is recorded.
              </div>
            </div>
            <CBadge color="danger" className="px-3 py-2">
              Outstanding: {formatCurrency(approvedPenaltyBalance)}
            </CBadge>
          </div>
        </CCardHeader>
        <CCardBody className="p-0">
          {penaltiesLoading ? (
            <div className="text-center py-4"><CSpinner size="sm" /> <span className="ms-2">Loading penalties...</span></div>
          ) : filteredPenalties.length === 0 ? (
            <div className="text-center text-body-secondary py-4">
              No staff penalties match the selected filters.
            </div>
          ) : (
            <div className="table-responsive">
              <CTable hover align="middle" className="mb-0">
                <CTableHead>
                  <CTableRow>
                    <CTableHeaderCell className="px-4">Staff</CTableHeaderCell>
                    <CTableHeaderCell>Penalty Type</CTableHeaderCell>
                    <CTableHeaderCell>Reason</CTableHeaderCell>
                    <CTableHeaderCell className="text-end">Penalty</CTableHeaderCell>
                    <CTableHeaderCell className="text-end">Deducted</CTableHeaderCell>
                    <CTableHeaderCell className="text-end">Balance</CTableHeaderCell>
                    <CTableHeaderCell>Date</CTableHeaderCell>
                    <CTableHeaderCell>Status</CTableHeaderCell>
                  </CTableRow>
                </CTableHead>
                <CTableBody>
                  {filteredPenalties.map((penalty) => {
                    const deducted = Number(penalty.deductedAmount || 0)
                    const balance = getPenaltyBalance(penalty)
                    const staffName =
                      penalty.Staff?.User?.fullname ||
                      penalty.Staff?.User?.name ||
                      penalty.Staff?.name ||
                      staffs.find((staff) => String(staff.id) === String(penalty.StaffId ?? penalty.staffId))?.User?.fullname ||
                      `Staff #${penalty.StaffId ?? penalty.staffId ?? '-'}`
                    const status = String(penalty.status || 'pending').toLowerCase()
                    return (
                      <CTableRow key={penalty.id}>
                        <CTableDataCell className="px-4 fw-semibold">{staffName}</CTableDataCell>
                        <CTableDataCell>
                          <CBadge color="secondary">{String(penalty.penaltyType || '').replaceAll('_', ' ')}</CBadge>
                        </CTableDataCell>
                        <CTableDataCell>{penalty.reason || '-'}</CTableDataCell>
                        <CTableDataCell className="text-end">{formatCurrency(penalty.penaltyAmount)}</CTableDataCell>
                        <CTableDataCell className="text-end text-success">{formatCurrency(deducted)}</CTableDataCell>
                        <CTableDataCell className="text-end fw-semibold text-danger">{formatCurrency(balance)}</CTableDataCell>
                        <CTableDataCell>
                          {penalty.penaltyDate ? new Date(penalty.penaltyDate).toLocaleDateString('en-NG') : '-'}
                        </CTableDataCell>
                        <CTableDataCell>
                          <CBadge color={status === 'deducted' ? 'success' : status === 'approved' ? 'warning' : status === 'waived' ? 'secondary' : 'info'}>
                            {status.toUpperCase()}
                          </CBadge>
                        </CTableDataCell>
                      </CTableRow>
                    )
                  })}
                </CTableBody>
              </CTable>
            </div>
          )}
        </CCardBody>
      </CCard>

      {/* =====================================================
          FOOTER SUMMARY
      ====================================================== */}

      {!loading && filteredCommissions.length > 0 && (
        <div className="d-flex justify-content-between align-items-center mt-3 px-1">
          <small className="text-body-secondary">
            Commission figures are based on the currently selected filters.
          </small>

          <div className="text-end">
            <div><strong className="text-primary">Total Commission: {formatCurrency(totalCommission)}</strong></div>
            <div className="small text-danger">Approved Penalties: - {formatCurrency(approvedPenaltyBalance)}</div>
            <div><strong className="text-success">Net Pending: {formatCurrency(netPendingCommission)}</strong></div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Commission
